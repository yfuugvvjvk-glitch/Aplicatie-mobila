import { createClient } from "npm:@supabase/supabase-js@2";

type DepartmentAssignment = {
  departmentId: string;
  role: "manager" | "member" | "employee" | "secretary" | "accountant" | "student";
};

type CreateUserRequest = {
  email: string;
  displayName: string;
  phone?: string;
  organizationId: string;
  departments: DepartmentAssignment[];
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getServiceRoleKey() {
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;

  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!secretKeys) return "";
  try {
    return (JSON.parse(secretKeys) as Record<string, string>).default || "";
  } catch {
    return "";
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return respond({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = getServiceRoleKey();
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Admin account provisioning is not configured.");
    return respond({ error: "Serviciul securizat de creare a conturilor nu este configurat." }, 503);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Sesiune invalidă." }, 401);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: adminRole, error: adminRoleError } = await admin
    .from("platform_super_admins")
    .select("user_id")
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (adminRoleError) {
    console.error("Could not verify platform admin role.", adminRoleError.message);
    return respond({ error: "Rolul de super-admin nu a putut fi verificat." }, 500);
  }
  if (!adminRole) return respond({ error: "Doar super-adminul poate crea conturi." }, 403);

  let payload: CreateUserRequest;
  try {
    payload = await request.json() as CreateUserRequest;
  } catch {
    return respond({ error: "Datele trimise nu sunt JSON valid." }, 400);
  }
  if (!payload || typeof payload !== "object") {
    return respond({ error: "Datele utilizatorului lipsesc." }, 400);
  }

  const email = String(payload.email || "").trim().toLowerCase();
  const displayName = String(payload.displayName || "").trim();
  const organizationId = String(payload.organizationId || "").trim();
  const phone = String(payload.phone || "").trim();
  const departments = Array.isArray(payload.departments) ? payload.departments : [];
  const validRoles = new Set([
    "manager",
    "member",
    "employee",
    "secretary",
    "accountant",
    "student",
  ]);
  const uniqueDepartmentIds = new Set(
    departments
      .map((item) => item?.departmentId)
      .filter((id): id is string => typeof id === "string"),
  );

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return respond({ error: "Introdu o adresă de e-mail validă." }, 400);
  }
  if (displayName.length < 2 || displayName.length > 100) {
    return respond({ error: "Numele trebuie să aibă între 2 și 100 de caractere." }, 400);
  }
  if (phone.length > 32 || !organizationId || !departments.length || departments.length > 20) {
    return respond({ error: "Alege organizația și între 1 și 20 de departamente." }, 400);
  }
  if (uniqueDepartmentIds.size !== departments.length
    || departments.some((item) => !item?.departmentId || !validRoles.has(item.role))) {
    return respond({ error: "Departamentele sau rolurile selectate nu sunt valide." }, 400);
  }

  const { data: targetDepartments, error: departmentError } = await admin
    .from("departments")
    .select("id, organization_id")
    .eq("organization_id", organizationId)
    .in("id", [...uniqueDepartmentIds]);
  if (departmentError) {
    console.error("Could not validate target departments.", departmentError.message);
    return respond({ error: "Departamentele nu au putut fi verificate." }, 500);
  }
  if ((targetDepartments || []).length !== departments.length) {
    return respond({ error: "Unul dintre departamente nu aparține organizației selectate." }, 400);
  }

  const { data: inviteData, error: inviteError } = await admin.auth.admin.inviteUserByEmail(
    email,
    {
      data: { full_name: displayName, phone },
      ...(Deno.env.get("USER_INVITE_REDIRECT_URL")
        ? { redirectTo: Deno.env.get("USER_INVITE_REDIRECT_URL") }
        : {}),
    },
  );
  if (inviteError || !inviteData.user) {
    console.error("Supabase could not invite the new account.", inviteError?.message);
    return respond({
      error: inviteError?.message || "Invitația nu a putut fi trimisă.",
    }, 400);
  }

  const userId = inviteData.user.id;
  const { error: organizationMembershipError } = await admin
    .from("organization_memberships")
    .upsert({
      organization_id: organizationId,
      user_id: userId,
      role: "member",
      status: "active",
      added_by: authData.user.id,
    }, { onConflict: "organization_id,user_id" });
  if (organizationMembershipError) {
    console.error("Invited user organization assignment failed.", organizationMembershipError.message);
    return respond({
      userId,
      warning: "Contul a fost creat și invitația trimisă, dar asocierea la organizație a eșuat. Reîncearcă asocierea din Administrare.",
    }, 207);
  }

  const membershipRows = departments.map((assignment) => ({
    organization_id: organizationId,
    department_id: assignment.departmentId,
    user_id: userId,
    role: assignment.role,
    status: "active",
    added_by: authData.user.id,
  }));
  const { error: departmentMembershipError } = await admin
    .from("department_memberships")
    .upsert(membershipRows, { onConflict: "department_id,user_id" });
  if (departmentMembershipError) {
    console.error("Invited user department assignment failed.", departmentMembershipError.message);
    return respond({
      userId,
      warning: "Contul și invitația au fost create, dar repartizarea în departamente a eșuat. Reîncearcă repartizarea din Administrare.",
    }, 207);
  }

  if (phone) {
    const { error: profileError } = await admin
      .from("user_profiles")
      .update({ phone })
      .eq("user_id", userId);
    if (profileError) {
      console.error("Invited user's phone could not be saved.", profileError.message);
    }
  }

  const { error: auditError } = await admin.from("organization_audit_logs").insert({
    organization_id: organizationId,
    actor_id: authData.user.id,
    action: "platform_user.invited",
    entity_type: "user",
    entity_id: userId,
    details: {
      email,
      display_name: displayName,
      department_ids: departments.map((item) => item.departmentId),
      roles: departments.map((item) => item.role),
    },
  });
  if (auditError) console.error("Could not record account invitation in the audit log.", auditError.message);

  return respond({ userId, invited: true });
});
