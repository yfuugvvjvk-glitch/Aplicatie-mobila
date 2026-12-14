import { isSupabaseConfigured, requireSupabase } from './supabase';
import {
  DEFAULT_CATEGORIES,
  getCachedData,
  getPendingChanges,
  removePendingChange,
  saveCachedData,
  queueChange,
} from '../utils/storage';

const userSyncLocks = new Map();

const toRemoteTask = (userId, task) => ({
  id: task.id,
  user_id: userId,
  title: task.title,
  description: task.description || '',
  priority: task.priority,
  category_id: task.categoryId,
  due_date: task.dueDate,
  starts_at: task.startsAt,
  ends_at: task.endsAt,
  has_reminder: Boolean(task.hasReminder),
  reminder_minutes_before: task.reminderMinutesBefore ?? 0,
  reminder_recurrence: task.reminderRecurrence || 'none',
  reminder_target: task.reminderTarget || 'start',
  reminder_at: task.reminderAt || null,
  location: task.location || '',
  domain_details: task.domainDetails || {},
  daily_reminder_enabled: Boolean(task.dailyReminderEnabled),
  daily_reminder_time: task.dailyReminderTime || null,
  task_recurrence: task.taskRecurrence || 'none',
  task_recurrence_interval: task.taskRecurrenceInterval ?? 1,
  task_recurrence_dates: task.taskRecurrenceDates || [],
  recurrence_anchor_at: task.recurrenceAnchorAt || null,
  recurrence_series_id: task.recurrenceSeriesId || task.id,
  recurrence_stopped: Boolean(task.recurrenceStopped),
  recurrence_until: task.recurrenceUntil || null,
  task_recurrence_count: task.taskRecurrenceCount ?? 1,
  recurrence_index: task.recurrenceIndex ?? 0,
  sub_tasks: task.subTasks || [],
  attachments: task.attachments || [],
  visibility: task.visibility || 'personal',
  assigned_member_ids: task.assignedMemberIds || [],
  target_department_ids: task.targetDepartmentIds || [],
  completed: Boolean(task.completed),
  created_at: task.createdAt,
  completed_at: task.completedAt,
});

const fromRemoteTask = (task) => ({
  id: task.id,
  title: task.title,
  description: task.description || '',
  priority: task.priority,
  categoryId: task.category_id,
  dueDate: task.due_date,
  startsAt: task.starts_at || null,
  endsAt: task.ends_at || null,
  hasReminder: task.has_reminder,
  reminderMinutesBefore: task.reminder_minutes_before ?? 0,
  reminderRecurrence: task.reminder_recurrence === 'permanent'
    ? 'none'
    : task.reminder_recurrence || 'none',
  reminderTarget: task.reminder_target ||
    (task.has_reminder && task.due_date ? 'dueDate' : 'start'),
  reminderAt: task.reminder_at || null,
  location: task.location || '',
  domainDetails: task.domain_details || {},
  dailyReminderEnabled: Boolean(task.daily_reminder_enabled),
  dailyReminderTime: task.daily_reminder_time || null,
  taskRecurrence: task.task_recurrence || 'none',
  taskRecurrenceInterval: task.task_recurrence_interval ?? 1,
  taskRecurrenceDates: task.task_recurrence_dates || [],
  recurrenceAnchorAt: task.recurrence_anchor_at || null,
  recurrenceSeriesId: task.recurrence_series_id || task.id,
  recurrenceStopped: Boolean(task.recurrence_stopped),
  recurrenceUntil: task.recurrence_until || null,
  taskRecurrenceCount: task.task_recurrence_count ?? 1,
  recurrenceIndex: task.recurrence_index ?? 0,
  subTasks: task.sub_tasks || [],
  attachments: task.attachments || [],
  visibility: task.visibility || 'personal',
  assignedMemberIds: task.assigned_member_ids || [],
  targetDepartmentIds: task.target_department_ids || [],
  completed: task.completed,
  createdAt: task.created_at,
  completedAt: task.completed_at,
});

const toRemoteCategory = (userId, category) => ({
  id: category.id,
  user_id: userId,
  name: category.name,
  color: category.color,
  icon: category.icon,
});

const fromRemoteCategory = (category) => ({
  id: category.id,
  name: category.name,
  color: category.color,
  icon: category.icon,
});

const toRemoteActivityEntry = (userId, entry) => ({
  id: entry.id,
  user_id: userId,
  domain: entry.domain,
  title: entry.title,
  occurred_at: entry.occurredAt,
  duration_minutes: entry.durationMinutes,
  metric_values: entry.metricValues || {},
  rating: entry.rating,
  notes: entry.notes || '',
  created_at: entry.createdAt,
});

const fromRemoteActivityEntry = (entry) => ({
  id: entry.id,
  domain: entry.domain,
  title: entry.title,
  occurredAt: entry.occurred_at,
  durationMinutes: entry.duration_minutes,
  metricValues: entry.metric_values || {},
  rating: entry.rating,
  notes: entry.notes || '',
  createdAt: entry.created_at,
});

const toRemoteDepartmentTask = (task) => ({
  id: task.id,
  organization_id: task.organizationId,
  department_id: task.departmentId,
  created_by: task.createdBy,
  assigned_to: task.assignedTo || null,
  title: task.title,
  description: task.description || '',
  priority: task.priority || 'medium',
  category_id: task.categoryId || null,
  due_date: task.dueDate || null,
  starts_at: task.startsAt || null,
  ends_at: task.endsAt || null,
  has_reminder: Boolean(task.hasReminder),
  reminder_minutes_before: task.reminderMinutesBefore ?? 0,
  reminder_recurrence: task.reminderRecurrence || 'none',
  reminder_target: task.reminderTarget || 'start',
  reminder_at: task.reminderAt || null,
  location: task.location || '',
  domain_details: task.domainDetails || {},
  task_recurrence: task.taskRecurrence || 'none',
  task_recurrence_interval: task.taskRecurrenceInterval ?? 1,
  task_recurrence_dates: task.taskRecurrenceDates || [],
  recurrence_anchor_at: task.recurrenceAnchorAt || null,
  recurrence_series_id: task.recurrenceSeriesId || task.id,
  recurrence_stopped: Boolean(task.recurrenceStopped),
  recurrence_until: task.recurrenceUntil || null,
  task_recurrence_count: task.taskRecurrenceCount ?? 1,
  recurrence_index: task.recurrenceIndex ?? 0,
  sub_tasks: task.subTasks || [],
  attachments: task.attachments || [],
  visibility: task.visibility || 'department',
  assigned_member_ids: task.assignedMemberIds || [],
  target_department_ids: task.targetDepartmentIds || [],
  member_confirmations: task.memberConfirmations || {},
  status: task.status || (task.completed ? 'completed' : 'pending'),
  completed: Boolean(task.completed),
  completed_at: task.completedAt || null,
  manager_review_status: task.managerReviewStatus || 'approved',
  manager_reviewed_by: task.managerReviewedBy || null,
  manager_reviewed_at: task.managerReviewedAt || null,
  created_at: task.createdAt,
  updated_at: task.updatedAt || task.createdAt,
});

const fromRemoteDepartmentTask = (task) => ({
  id: task.id,
  organizationId: task.organization_id,
  departmentId: task.department_id,
  createdBy: task.created_by,
  assignedTo: task.assigned_to,
  title: task.title,
  description: task.description || '',
  priority: task.priority,
  categoryId: task.category_id || null,
  dueDate: task.due_date,
  startsAt: task.starts_at || null,
  endsAt: task.ends_at || null,
  hasReminder: Boolean(task.has_reminder),
  reminderMinutesBefore: task.reminder_minutes_before ?? 0,
  reminderRecurrence: task.reminder_recurrence || 'none',
  reminderTarget: task.reminder_target || 'start',
  reminderAt: task.reminder_at || null,
  location: task.location || '',
  domainDetails: task.domain_details || {},
  taskRecurrence: task.task_recurrence || 'none',
  taskRecurrenceInterval: task.task_recurrence_interval ?? 1,
  taskRecurrenceDates: task.task_recurrence_dates || [],
  recurrenceAnchorAt: task.recurrence_anchor_at || null,
  recurrenceSeriesId: task.recurrence_series_id || task.id,
  recurrenceStopped: Boolean(task.recurrence_stopped),
  recurrenceUntil: task.recurrence_until || null,
  taskRecurrenceCount: task.task_recurrence_count ?? 1,
  recurrenceIndex: task.recurrence_index ?? 0,
  subTasks: task.sub_tasks || [],
  attachments: task.attachments || [],
  visibility: task.visibility || 'department',
  assignedMemberIds: task.assigned_member_ids || [],
  targetDepartmentIds: task.target_department_ids || [],
  memberConfirmations: task.member_confirmations || {},
  status: task.status || (task.completed ? 'completed' : 'pending'),
  completed: task.completed,
  completedAt: task.completed_at || null,
  managerReviewStatus: task.manager_review_status || 'approved',
  managerReviewedBy: task.manager_reviewed_by || null,
  managerReviewedAt: task.manager_reviewed_at || null,
  createdAt: task.created_at,
  updatedAt: task.updated_at,
});

const toRemoteTaskChangeRequest = (request) => {
  const proposedChanges = {};
  ['title', 'description', 'priority'].forEach((key) => {
    if (request.proposedChanges[key] !== undefined) {
      proposedChanges[key] = request.proposedChanges[key];
    }
  });
  if (request.proposedChanges.dueDate !== undefined) {
    proposedChanges.due_date = request.proposedChanges.dueDate;
  }
  return {
    id: request.id,
    organization_id: request.organizationId,
    department_id: request.departmentId,
    task_id: request.taskId,
    requester_id: request.requesterId,
    target_user_id: request.targetUserId,
    proposed_changes: proposedChanges,
    status: request.status || 'pending',
    review_note: request.reviewNote || '',
    responded_by: request.respondedBy || null,
    responded_at: request.respondedAt || null,
    created_at: request.createdAt,
  };
};

const fromRemoteTaskChangeRequest = (request) => {
  const { due_date: dueDate, ...proposedChanges } = request.proposed_changes || {};
  return {
    id: request.id,
    organizationId: request.organization_id,
    departmentId: request.department_id,
    taskId: request.task_id,
    requesterId: request.requester_id,
    targetUserId: request.target_user_id,
    proposedChanges: {
      ...proposedChanges,
      ...(dueDate !== undefined ? { dueDate } : {}),
    },
    status: request.status,
    reviewNote: request.review_note || '',
    respondedBy: request.responded_by,
    respondedAt: request.responded_at,
    createdAt: request.created_at,
  };
};

const fromRemoteOrganization = (organization) => ({
  id: organization.id,
  name: organization.name,
  createdBy: organization.created_by,
  createdAt: organization.created_at,
});

const fromRemoteOrganizationMembership = (membership) => ({
  organizationId: membership.organization_id,
  userId: membership.user_id,
  role: membership.role,
  status: membership.status,
  addedBy: membership.added_by,
  createdAt: membership.created_at,
});

const fromRemoteDepartment = (department) => ({
  id: department.id,
  organizationId: department.organization_id,
  name: department.name,
  createdAt: department.created_at,
});

const fromRemoteDepartmentMembership = (membership) => ({
  organizationId: membership.organization_id,
  departmentId: membership.department_id,
  userId: membership.user_id,
  role: membership.role,
  status: membership.status,
  addedBy: membership.added_by,
  createdAt: membership.created_at,
});

const fromRemoteUserProfile = (profile) => ({
  userId: profile.user_id,
  displayName: profile.display_name,
  email: profile.email || '',
  emailVerifiedAt: profile.email_verified_at,
  phone: profile.phone || '',
  address: profile.address || '',
  avatarUrl: profile.avatar_url || '',
  phoneVerifiedAt: profile.phone_verified_at,
  updatedAt: profile.updated_at,
});

const fromRemoteAuditLog = (log, profileByUser) => ({
  id: log.id,
  organizationId: log.organization_id,
  departmentId: log.department_id,
  actorId: log.actor_id,
  actorName: profileByUser.get(log.actor_id)?.displayName || 'Utilizator',
  action: log.action,
  entityType: log.entity_type,
  entityId: log.entity_id,
  details: log.details || {},
  createdAt: log.created_at,
});

const fromRemoteWorkspaceAccessRequest = (request, profileByUser) => ({
  id: request.id,
  userId: request.user_id,
  displayName: profileByUser.get(request.user_id)?.displayName || 'Utilizator',
  email: profileByUser.get(request.user_id)?.email || '',
  requestNote: request.request_note || '',
  status: request.status,
  assignedDepartmentId: request.assigned_department_id,
  assignedRole: request.assigned_role,
  reviewedBy: request.reviewed_by,
  reviewedAt: request.reviewed_at,
  createdAt: request.created_at,
});

async function applyChange(client, userId, change) {
  if (change.entity === 'taskChangeDecision') {
    const { error } = await client.rpc('respond_to_department_task_change', {
      request_id: change.record.requestId,
      accept_change: change.record.accepted,
      response_note: change.record.note || '',
    });
    if (error) throw error;
    return;
  }

  const table = change.entity === 'task'
    ? 'tasks'
    : change.entity === 'category'
    ? 'categories'
    : change.entity === 'departmentTask'
    ? 'department_tasks'
    : change.entity === 'taskChangeRequest'
    ? 'department_task_change_requests'
    : 'activity_entries';
  const id = change.record.id;

  if (change.operation === 'delete') {
    let query = client.from(table).delete().eq('id', id);
    if (change.entity === 'task' || change.entity === 'category' ||
      change.entity === 'activityEntry') {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error) throw error;
    return;
  }

  const record = change.entity === 'task'
    ? toRemoteTask(userId, change.record)
    : change.entity === 'category'
    ? toRemoteCategory(userId, change.record)
    : change.entity === 'departmentTask'
    ? toRemoteDepartmentTask(change.record)
    : change.entity === 'taskChangeRequest'
    ? toRemoteTaskChangeRequest(change.record)
    : toRemoteActivityEntry(userId, change.record);
  if (change.entity === 'taskChangeRequest') {
    const { error } = await client.from(table).insert(record);
    if (error?.code === '23505') {
      const { data: existing, error: lookupError } = await client
        .from(table)
        .select('requester_id, proposed_changes')
        .eq('id', id)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (existing?.requester_id === userId) return;
    }
    if (error) throw error;
    return;
  }

  const conflictColumns = change.entity === 'departmentTask' ? 'id' : 'user_id,id';
  let result = await client.from(table).upsert(record, { onConflict: conflictColumns });

  if (result.error) {
    const match = result.error.message?.match(/['"]([^'"]+)['"] column/i);
    if (match && change.entity === 'task') {
      const currentTaskColumns = new Set([
        'starts_at',
        'ends_at',
        'reminder_minutes_before',
        'reminder_recurrence',
        'reminder_target',
        'task_recurrence',
        'task_recurrence_interval',
        'task_recurrence_dates',
        'recurrence_anchor_at',
        'recurrence_series_id',
        'recurrence_stopped',
        'recurrence_until',
      ]);
      if (currentTaskColumns.has(match[1])) {
        throw new Error(
          'Schema Supabase nu include încă programarea și recurența task-urilor. '
          + 'Aplică actualizarea din supabase/schema.sql și sincronizează din nou.'
        );
      }
    }
    throw result.error;
  }
}

function mergePending(remoteRecords, changes) {
  const records = new Map(remoteRecords.map((record) => [record.id, record]));
  for (const change of changes) {
    if (change.operation === 'delete') records.delete(change.record.id);
    else records.set(change.record.id, change.record);
  }
  return [...records.values()];
}

function mergePendingTaskChangeRequests(remoteRequests, changes) {
  const requests = new Map(remoteRequests.map((request) => [request.id, request]));
  for (const change of changes) {
    if (change.entity === 'taskChangeRequest') {
      if (change.operation === 'delete') requests.delete(change.record.id);
      else requests.set(change.record.id, change.record);
    }
    if (change.entity === 'taskChangeDecision') {
      const request = requests.get(change.record.requestId);
      if (request) {
        requests.set(request.id, {
          ...request,
          status: change.record.accepted ? 'accepted' : 'declined',
          reviewNote: change.record.note || '',
          respondedBy: change.record.userId,
          respondedAt: change.record.respondedAt,
        });
      }
    }
  }
  return [...requests.values()];
}

function mergePendingDepartmentTasks(remoteTasks, changes) {
  const tasks = new Map(remoteTasks.map((task) => [task.id, task]));
  for (const change of changes) {
    if (change.entity === 'departmentTask') {
      if (change.operation === 'delete') tasks.delete(change.record.id);
      else tasks.set(change.record.id, change.record);
    }
    if (change.entity === 'taskChangeDecision' && change.record.accepted) {
      const task = tasks.get(change.record.taskId);
      if (task) tasks.set(task.id, { ...task, ...change.record.proposedChanges });
    }
  }
  return [...tasks.values()];
}

async function syncUserDataUnlocked(userId, { supportSession = false } = {}) {
  const client = requireSupabase();
  const cached = supportSession
    ? {
      tasks: [],
      categories: [],
      activityEntries: [],
      organizations: [],
      organizationMemberships: [],
      departments: [],
      departmentMemberships: [],
      organizationMembers: [],
      departmentTasks: [],
      taskChangeRequests: [],
      organizationAuditLogs: [],
      platformSuperAdmins: [],
      workspaceAccessRequests: [],
    }
    : await getCachedData(userId);
  const categoryResponse = await client
    .from('categories')
    .select('id')
    .eq('user_id', userId);
  if (categoryResponse.error) throw categoryResponse.error;

  let localCategories = cached.categories;
  if (!supportSession && categoryResponse.data.length === 0 && localCategories.length === 0) {
    localCategories = DEFAULT_CATEGORIES;
    for (const category of localCategories) {
      await queueChange(userId, 'category', 'upsert', category);
    }
  }

  const changes = (supportSession ? [] : await getPendingChanges(userId)).sort((left, right) => {
    const priority = (change) => {
      if (change.entity === 'category') return change.operation === 'delete' ? 3 : 0;
      if (change.entity === 'task') return 1;
      if (change.entity === 'departmentTask') return 2;
      if (change.entity === 'taskChangeRequest') return 3;
      if (change.entity === 'taskChangeDecision') return 4;
      return 2;
    };
    return priority(left) - priority(right);
  });
  for (const change of changes) {
    await applyChange(client, userId, change);
    await removePendingChange(userId, change.id);
  }

  let [
    { data: tasks, error: tasksError },
    { data: categories, error: categoriesError },
    { data: activityEntries, error: activityEntriesError },
    { data: organizations, error: organizationsError },
    { data: organizationMemberships, error: organizationMembershipsError },
    { data: departments, error: departmentsError },
    { data: departmentMemberships, error: departmentMembershipsError },
    { data: userProfiles, error: userProfilesError },
    { data: departmentTasks, error: departmentTasksError },
    { data: taskChangeRequests, error: taskChangeRequestsError },
    { data: organizationAuditLogs, error: organizationAuditLogsError },
    { data: platformSuperAdmins, error: platformSuperAdminsError },
    { data: workspaceAccessRequests, error: workspaceAccessRequestsError },
  ] =
    await Promise.all([
      client.from('tasks').select('*').eq('user_id', userId),
      client.from('categories').select('*').eq('user_id', userId),
      client.from('activity_entries').select('*').eq('user_id', userId),
      client.from('organizations').select('*'),
      client.from('organization_memberships').select('*'),
      client.from('departments').select('*'),
      client.from('department_memberships').select('*'),
      client.from('user_profiles').select('*'),
      client.from('department_tasks').select('*'),
      client.from('department_task_change_requests').select('*'),
      client.from('organization_audit_logs').select('*').order('created_at', { ascending: false }),
      client.from('platform_super_admins').select('user_id').eq('user_id', userId),
      client.from('workspace_access_requests').select('*').order('created_at', { ascending: false }),
    ]);
  if (tasksError) throw tasksError;
  if (categoriesError) throw categoriesError;
  if (activityEntriesError) throw activityEntriesError;
  const organizationResponses = [
    organizationsError,
    organizationMembershipsError,
    departmentsError,
    departmentMembershipsError,
    userProfilesError,
    departmentTasksError,
    taskChangeRequestsError,
    organizationAuditLogsError,
    platformSuperAdminsError,
    workspaceAccessRequestsError,
  ];
  const organizationError = organizationResponses.find(Boolean);
  if (organizationError) throw organizationError;

  const pending = supportSession ? [] : await getPendingChanges(userId);
  const pendingTasks = pending.filter((change) => change.entity === 'task');
  const pendingCategories = pending.filter((change) => change.entity === 'category');
  const membershipByUser = new Map();
  const normalizedDepartmentMemberships = (departmentMemberships || [])
    .map(fromRemoteDepartmentMembership);
  normalizedDepartmentMemberships.forEach((membership) => {
    const member = membershipByUser.get(membership.userId) || {
      userId: membership.userId,
      departmentIds: [],
      role: membership.role,
    };
    member.departmentIds.push(membership.departmentId);
    if (membership.role === 'manager') member.role = 'manager';
    membershipByUser.set(membership.userId, member);
  });
  const normalizedProfiles = (userProfiles || []).map(fromRemoteUserProfile);
  const profileByUser = new Map(normalizedProfiles.map((profile) => [profile.userId, profile]));
  const organizationMembers = [...membershipByUser.values()].map((membership) => {
    const profile = profileByUser.get(membership.userId);
    return {
      ...membership,
      displayName: profile?.displayName || 'Utilizator',
      email: profile?.email || '',
      phone: profile?.phone || '',
      address: profile?.address || '',
      avatarUrl: profile?.avatarUrl || '',
    };
  });
  const normalizedAuditLogs = (organizationAuditLogs || [])
    .map((log) => fromRemoteAuditLog(log, profileByUser));
  const data = {
    tasks: mergePending((tasks || []).map(fromRemoteTask), pendingTasks),
    categories: mergePending(
      (categories || []).map(fromRemoteCategory),
      pendingCategories
    ),
    activityEntries: mergePending(
      (activityEntries || []).map(fromRemoteActivityEntry),
      pending.filter((change) => change.entity === 'activityEntry')
    ),
    organizations: (organizations || []).map(fromRemoteOrganization),
    organizationMemberships: (organizationMemberships || [])
      .map(fromRemoteOrganizationMembership),
    departments: (departments || []).map(fromRemoteDepartment),
    departmentMemberships: normalizedDepartmentMemberships,
    organizationMembers,
    departmentTasks: mergePendingDepartmentTasks(
      (departmentTasks || []).map(fromRemoteDepartmentTask),
      pending
    ),
    taskChangeRequests: mergePendingTaskChangeRequests(
      (taskChangeRequests || []).map(fromRemoteTaskChangeRequest),
      pending
    ),
    organizationAuditLogs: normalizedAuditLogs,
    platformSuperAdmins: (platformSuperAdmins || []).map((admin) => ({
      userId: admin.user_id,
    })),
    workspaceAccessRequests: (workspaceAccessRequests || [])
      .map((request) => fromRemoteWorkspaceAccessRequest(request, profileByUser)),
  };

  if (!supportSession) await saveCachedData(userId, data);
  return data;
}

export async function syncUserData(userId, options = {}) {
  const lockKey = options.supportSession ? `support:${userId}` : userId;
  const previousSync = userSyncLocks.get(lockKey) || Promise.resolve();
  let releaseSync;
  const currentSync = new Promise((resolve) => {
    releaseSync = resolve;
  });
  userSyncLocks.set(lockKey, currentSync);

  try {
    await previousSync;
    return await syncUserDataUnlocked(userId, options);
  } finally {
    releaseSync();
    if (userSyncLocks.get(lockKey) === currentSync) userSyncLocks.delete(lockKey);
  }
}

export async function saveSupportChange(userId, entity, operation, record) {
  await applyChange(requireSupabase(), userId, { entity, operation, record });
}

// Sincronizarea conturilor demo între dispozitive: întregul workspace este
// păstrat într-un singur rând per cont demo (tabelul `demo_snapshots`).
export async function fetchDemoSnapshot(userId) {
  if (!userId || !isSupabaseConfigured) return null;
  const { data, error } = await requireSupabase()
    .from('demo_snapshots')
    .select('data, updated_at')
    .eq('demo_user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data || !data.data || typeof data.data !== 'object') return null;
  return { data: data.data, updatedAt: data.updated_at };
}

export async function saveDemoSnapshot(userId, data) {
  if (!userId || !isSupabaseConfigured) return null;
  const updatedAt = new Date().toISOString();
  const { error } = await requireSupabase()
    .from('demo_snapshots')
    .upsert(
      { demo_user_id: userId, data, updated_at: updatedAt },
      { onConflict: 'demo_user_id' },
    );
  if (error) throw error;
  return updatedAt;
}

export async function saveOfflineChange(userId, entity, operation, record) {
  await queueChange(userId, entity, operation, record);
  const cached = await getCachedData(userId);
  const key = entity === 'task'
    ? 'tasks'
    : entity === 'category'
    ? 'categories'
    : entity === 'departmentTask'
    ? 'departmentTasks'
    : entity === 'taskChangeRequest'
    ? 'taskChangeRequests'
    : entity === 'activityEntry'
    ? 'activityEntries'
    : null;
  if (!key) throw new Error(`Entitatea offline nu este acceptată: ${entity}.`);
  const records = cached[key];
  const updated = operation === 'delete'
    ? records.filter((item) => item.id !== record.id)
    : [...records.filter((item) => item.id !== record.id), record];
  await saveCachedData(userId, {
    ...cached,
    [key]: updated,
  });
}

export async function getCloudTaskSummary() {
  const { data, error } = await requireSupabase().functions.invoke('task-summary', {
    method: 'GET',
  });
  if (error) throw error;

  const counters = ['total', 'completed', 'active', 'overdue', 'highPriorityActive', 'categories'];
  if (!data || counters.some((key) => !Number.isInteger(data[key]) || data[key] < 0)) {
    throw new Error('Serviciul cloud a returnat un rezumat cu format invalid.');
  }
  return data;
}

export function getSyncErrorMessage(error) {
  return error?.message || 'Sincronizarea cu Supabase a eșuat.';
}
