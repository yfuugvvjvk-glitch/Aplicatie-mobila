import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTask } from '../context/TaskContext';
import { DEFAULT_CATEGORIES } from '../utils/storage';

const TABS = [
  { key: 'tasks', label: 'Task-uri' },
  { key: 'members', label: 'Membri' },
  { key: 'approvals', label: 'Aprobări' },
  { key: 'activity', label: 'Jurnal' },
  { key: 'messages', label: 'Mesaje' },
];

const PRIORITIES = [
  { key: 'low', label: 'Scăzută' },
  { key: 'medium', label: 'Medie' },
  { key: 'high', label: 'Ridicată' },
];

const PRIORITY_LABELS = {
  low: 'Scăzută',
  medium: 'Medie',
  high: 'Ridicată',
};

const TASK_STATUS_LABELS = {
  pending: 'În așteptare',
  in_progress: 'În lucru',
  completed: 'Finalizat',
  cancelled: 'Anulat',
};

const TASK_STATUS_FILTERS = [
  { key: 'all', label: 'Toate' },
  { key: 'pending', label: 'Așteaptă' },
  { key: 'in_progress', label: 'În lucru' },
  { key: 'completed', label: 'Finalizate' },
  { key: 'cancelled', label: 'Anulate' },
];

const ACTION_LABELS = {
  'department_task.created': 'Task de departament creat',
  'department_task.updated': 'Task de departament actualizat',
  'department_task.deleted': 'Task de departament șters',
  'department_task_change.submitted': 'Modificare trimisă spre aprobare',
  'department_task_change.accepted': 'Modificare acceptată',
  'department_task_change.declined': 'Modificare respinsă',
  'department_task_submission.approved': 'Task nou acceptat de manager',
  'department_task_submission.declined': 'Task nou respins de manager',
};

function formatDate(value) {
  if (!value) return 'Fără termen';
  return new Date(value).toLocaleString('ro-RO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getMemberName(members, userId) {
  return members.find((member) => member.userId === userId)?.displayName || 'Membru';
}

function Field({ label, value, onChangeText, placeholder, multiline = false }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multilineInput]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        maxLength={multiline ? 2000 : 100}
      />
    </View>
  );
}

function EmptyState({ title, description }) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
    </View>
  );
}

export default function OrganizationScreen({ navigation }) {
  const {
    user,
    organizations,
    organizationMemberships,
    departments,
    departmentMemberships,
    organizationMembers,
    departmentTasks,
    taskChangeRequests,
    organizationAuditLogs,
    platformSuperAdmins,
    tasks,
    setDepartmentTaskStatus,
    reviewDepartmentTaskSubmission,
    confirmDepartmentTaskMember,
    createOrganization,
    addDepartmentMember,
    removeDepartmentMember,
    submitDepartmentTaskChange,
    respondToDepartmentTaskChange,
    workspaceAccessRequests,
    submitWorkspaceAccessRequest,
    reviewWorkspaceAccessRequest,
    listWorkspaceConversations,
    listWorkspaceMessages,
    sendWorkspaceMessage,
    deleteWorkspaceMessage,
    createWorkspaceConversation,
  } = useTask();
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedTab, setSelectedTab] = useState('tasks');
  const [createOrganizationVisible, setCreateOrganizationVisible] = useState(false);
  const [organizationName, setOrganizationName] = useState('');
  const [addMemberVisible, setAddMemberVisible] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('member');
  const [memberError, setMemberError] = useState('');
  const [memberSaving, setMemberSaving] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [proposalVisible, setProposalVisible] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [selectedTargetUserId, setSelectedTargetUserId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingResponseId, setPendingResponseId] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusBusy, setTaskStatusBusy] = useState('');
  const [accessRequestNote, setAccessRequestNote] = useState('');
  const [accessRequestError, setAccessRequestError] = useState('');
  const [accessRequestBusy, setAccessRequestBusy] = useState(false);
  const [reviewingAccessRequestId, setReviewingAccessRequestId] = useState('');
  const [accessDepartmentSelections, setAccessDepartmentSelections] = useState({});
  const [conversations, setConversations] = useState([]);
  const [selectedConversationId, setSelectedConversationId] = useState('');
  const [messages, setMessages] = useState([]);
  const [messageDraft, setMessageDraft] = useState('');
  const [messageError, setMessageError] = useState('');
  const [newConversationTitle, setNewConversationTitle] = useState('');

  useEffect(() => {
    if (user?.isDemo || !selectedDepartmentId) return;
    let active = true;
    listWorkspaceConversations()
      .then((items) => {
        if (active) setConversations(items);
      })
      .catch((error) => setMessageError(error.message));
    return () => {
      active = false;
    };
  }, [user?.id, user?.isDemo, selectedDepartmentId, listWorkspaceConversations]);

  useEffect(() => {
    if (!selectedConversationId) {
      return;
    }
    listWorkspaceMessages(selectedConversationId)
      .then(setMessages)
      .catch((error) => setMessageError(error.message));
  }, [selectedConversationId, listWorkspaceMessages]);

  const isPlatformSuperAdmin = !user?.isDemo
    && platformSuperAdmins.some((admin) => admin.userId === user?.id);
  const isDemoWorkspaceAdmin = user?.isDemo && user?.demoRole === 'admin';
  const isDemoWorkspaceEditor = user?.isDemo
    && user?.demoRole
    && user.demoRole !== 'demo';
  const canEditWorkspace = !user?.isDemo || isDemoWorkspaceEditor;
  const myDepartmentIds = useMemo(
    () => new Set(departmentMemberships
      .filter((membership) => (
        (isPlatformSuperAdmin || membership.userId === user?.id)
        && membership.status !== 'suspended'
      ))
      .map((membership) => membership.departmentId)),
    [departmentMemberships, isPlatformSuperAdmin, user?.id]
  );
  const myDepartments = departments.filter((department) => myDepartmentIds.has(department.id));
  const selectedDepartment = myDepartments.find(
    (department) => department.id === selectedDepartmentId
  ) || myDepartments[0];
  const members = organizationMembers.filter(
    (member) => departmentMemberships.some((membership) =>
      membership.departmentId === selectedDepartment?.id
      && membership.userId === member.userId
      && membership.status !== 'suspended'
    )
  );
  const currentMembership = departmentMemberships.find(
    (membership) => membership.departmentId === selectedDepartment?.id
      && membership.userId === user?.id
  );
  const currentOrganizationMembership = organizationMemberships.find((membership) =>
    membership.organizationId === selectedDepartment?.organizationId
    && membership.userId === user?.id
  );
  const organizationRole = currentOrganizationMembership?.role;
  const canManageMembers = canEditWorkspace && (isPlatformSuperAdmin
    || (currentOrganizationMembership?.status !== 'suspended'
    && ['owner', 'admin'].includes(organizationRole))
    || (currentMembership?.status !== 'suspended' && currentMembership?.role === 'manager'));
  const visibleTasks = departmentTasks.filter(
    (task) => task.departmentId === selectedDepartment?.id
  );
  const taskStats = {
    pending: visibleTasks.filter((task) => (task.status || 'pending') === 'pending').length,
    in_progress: visibleTasks.filter((task) => task.status === 'in_progress').length,
    completed: visibleTasks.filter((task) => task.status === 'completed' || task.completed).length,
    cancelled: visibleTasks.filter((task) => task.status === 'cancelled').length,
  };
  const filteredTasks = visibleTasks.filter((task) => {
    const status = task.status || (task.completed ? 'completed' : 'pending');
    const matchesStatus = taskStatusFilter === 'all' || status === taskStatusFilter;
    const matchesSearch = `${task.title} ${task.description || ''}`
      .toLocaleLowerCase('ro-RO')
      .includes(taskSearch.trim().toLocaleLowerCase('ro-RO'));
    return matchesStatus && matchesSearch;
  });
  const pendingRequests = taskChangeRequests.filter(
    (request) => request.departmentId === selectedDepartment?.id
      && request.targetUserId === user?.id
      && request.status === 'pending'
  );
  const pendingManagerTasks = visibleTasks.filter((task) =>
    task.managerReviewStatus === 'pending'
    && currentMembership?.role === 'manager'
    && task.assignedTo === user?.id
  );
  const activity = organizationAuditLogs.filter(
    (entry) => entry.departmentId === selectedDepartment?.id
  );
  const pendingAccessRequests = workspaceAccessRequests.filter(
    (request) => request.status === 'pending'
  );
  const ownPendingAccessRequest = workspaceAccessRequests.find(
    (request) => request.userId === user?.id && request.status === 'pending'
  );

  const handleSubmitAccessRequest = async () => {
    if (accessRequestBusy) return;
    setAccessRequestBusy(true);
    setAccessRequestError('');
    try {
      await submitWorkspaceAccessRequest(accessRequestNote);
      setAccessRequestNote('');
    } catch (error) {
      setAccessRequestError(error.message || 'Cererea de acces nu a putut fi trimisă.');
    } finally {
      setAccessRequestBusy(false);
    }
  };

  const handleReviewAccessRequest = async (request, accepted) => {
    if (reviewingAccessRequestId) return;
    const departmentId = accessDepartmentSelections[request.id] || departments[0]?.id;
    if (accepted && !departmentId) {
      setAccessRequestError('Creează un departament înainte să aprobi cererea.');
      return;
    }
    setReviewingAccessRequestId(request.id);
    setAccessRequestError('');
    try {
      await reviewWorkspaceAccessRequest({
        requestId: request.id,
        accepted,
        departmentId,
        role: 'member',
      });
    } catch (error) {
      setAccessRequestError(error.message || 'Cererea nu a putut fi procesată.');
    } finally {
      setReviewingAccessRequestId('');
    }
  };

  const renderAccessRequestPanel = () => (
    <View style={styles.accessRequestPanel}>
      <Text style={styles.sectionTitle}>Cereri de acces ({pendingAccessRequests.length})</Text>
      {accessRequestError ? <Text style={styles.errorText}>{accessRequestError}</Text> : null}
      {pendingAccessRequests.length ? pendingAccessRequests.map((request) => (
        <View key={request.id} style={styles.accessRequestCard}>
          <Text style={styles.cardTitle}>{request.displayName}</Text>
          {request.email ? <Text style={styles.cardMeta}>{request.email}</Text> : null}
          {request.requestNote ? <Text style={styles.cardDescription}>{request.requestNote}</Text> : null}
          <Text style={styles.cardMeta}>Trimisă: {formatDate(request.createdAt)}</Text>
          <Text style={styles.fieldLabel}>Repartizează la</Text>
          <View style={styles.priorityList}>
            {departments.map((department) => (
              <TouchableOpacity
                key={department.id}
                style={[
                  styles.priorityOption,
                  (accessDepartmentSelections[request.id] || departments[0]?.id) === department.id
                    && styles.priorityOptionActive,
                ]}
                onPress={() => setAccessDepartmentSelections((current) => ({
                  ...current,
                  [request.id]: department.id,
                }))}
                accessibilityRole="radio"
                accessibilityState={{
                  checked: (accessDepartmentSelections[request.id] || departments[0]?.id)
                    === department.id,
                }}
              >
                <Text style={[
                  styles.priorityOptionText,
                  (accessDepartmentSelections[request.id] || departments[0]?.id) === department.id
                    && styles.priorityOptionTextActive,
                ]}>
                  {department.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.responseRow}>
            <TouchableOpacity
              style={styles.acceptButton}
              onPress={() => handleReviewAccessRequest(request, true)}
              disabled={Boolean(reviewingAccessRequestId)}
              accessibilityRole="button"
            >
              <Text style={styles.responseButtonText}>Aprobă și repartizează</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.declineButton}
              onPress={() => handleReviewAccessRequest(request, false)}
              disabled={Boolean(reviewingAccessRequestId)}
              accessibilityRole="button"
            >
              <Text style={styles.responseButtonText}>Respinge</Text>
            </TouchableOpacity>
          </View>
        </View>
      )) : (
        <EmptyState
          title="Nu există cereri în așteptare"
          description="Cereri noi de repartizare vor apărea aici."
        />
      )}
    </View>
  );

  const openAddTask = () => {
    if (!selectedDepartment) return;
    navigation.navigate('Home', {
      screen: 'AddTask',
      params: { scope: 'team', departmentId: selectedDepartment.id },
    });
  };

  const handleCreateConversation = async () => {
    if (!selectedDepartment || !newConversationTitle.trim()) return;
    setMessageError('');
    try {
      const conversation = await createWorkspaceConversation({
        title: newConversationTitle,
        departmentId: selectedDepartment.id,
        kind: 'department',
        memberIds: members.map((member) => member.userId),
      });
      setNewConversationTitle('');
      setConversations((current) => [conversation, ...current]);
      setSelectedConversationId(conversation.id);
    } catch (error) {
      setMessageError(error.message || 'Conversația nu a putut fi creată.');
    }
  };

  const handleSendMessage = async () => {
    if (!selectedConversationId || (!messageDraft.trim())) return;
    setMessageError('');
    try {
      const message = await sendWorkspaceMessage({
        conversationId: selectedConversationId,
        body: messageDraft,
      });
      setMessages((current) => [...current, message]);
      setMessageDraft('');
    } catch (error) {
      setMessageError(error.message || 'Mesajul nu a putut fi trimis.');
    }
  };

  const handleCreateOrganization = async () => {
    if (saving) return;
    setSaving(true);
    setFormError('');
    try {
      await createOrganization(organizationName);
      setCreateOrganizationVisible(false);
      setOrganizationName('');
    } catch (error) {
      setFormError(error.message || 'Organizația nu a putut fi creată.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async () => {
    if (!selectedDepartment || memberSaving) return;
    setMemberSaving(true);
    setMemberError('');
    try {
      await addDepartmentMember({
        departmentId: selectedDepartment.id,
        email: memberEmail,
        role: memberRole,
      });
      setAddMemberVisible(false);
      setMemberEmail('');
      setMemberRole('member');
    } catch (error) {
      setMemberError(error.message || 'Membrul nu a putut fi adăugat.');
    } finally {
      setMemberSaving(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!selectedDepartment || !memberToRemove || memberSaving) return;
    setMemberSaving(true);
    setMemberError('');
    try {
      await removeDepartmentMember(selectedDepartment.id, memberToRemove.userId);
      setMemberToRemove(null);
    } catch (error) {
      setMemberError(error.message || 'Membrul nu a putut fi eliminat.');
    } finally {
      setMemberSaving(false);
    }
  };

  const openProposal = (task) => {
    const responsibleUserIds = [task.createdBy, task.assignedTo]
      .filter((targetId) => targetId && targetId !== user?.id);
    const possibleTargets = members.filter(
      (member) => responsibleUserIds.includes(member.userId)
    );
    const preferredTarget = possibleTargets[0]?.userId;
    setSelectedTask(task);
    setSelectedTargetUserId(preferredTarget || possibleTargets[0]?.userId || '');
    setTitle(task.title);
    setDescription(task.description || '');
    setPriority(task.priority || 'medium');
    setFormError('');
    setProposalVisible(true);
  };

  const handleSubmitProposal = async () => {
    if (!selectedTask || saving) return;
    const changes = {};
    if (title.trim() !== selectedTask.title) changes.title = title.trim();
    if (description.trim() !== (selectedTask.description || '')) {
      changes.description = description.trim();
    }
    if (priority !== selectedTask.priority) changes.priority = priority;
    setSaving(true);
    setFormError('');
    try {
      await submitDepartmentTaskChange({
        taskId: selectedTask.id,
        targetUserId: selectedTargetUserId,
        proposedChanges: changes,
      });
      setProposalVisible(false);
      setSelectedTask(null);
      setTitle('');
      setDescription('');
      setPriority('medium');
      setFormError('');
    } catch (error) {
      setFormError(error.message || 'Solicitarea nu a putut fi trimisă.');
    } finally {
      setSaving(false);
    }
  };

  const handleResponse = async (request, accepted) => {
    if (pendingResponseId) return;
    setPendingResponseId(request.id);
    try {
      await respondToDepartmentTaskChange(request.id, accepted);
    } catch (error) {
      setFormError(error.message || 'Răspunsul nu a putut fi salvat.');
    } finally {
      setPendingResponseId('');
    }
  };

  const handleSetTaskStatus = async (task, status) => {
    if (taskStatusBusy) return;
    setTaskStatusBusy(task.id);
    setFormError('');
    try {
      await setDepartmentTaskStatus(task.id, status);
    } catch (error) {
      setFormError(error.message || 'Statusul task-ului nu a putut fi actualizat.');
    } finally {
      setTaskStatusBusy('');
    }
  };

  const handleReviewTaskSubmission = async (task, accepted) => {
    if (pendingResponseId) return;
    setPendingResponseId(task.id);
    setFormError('');
    try {
      await reviewDepartmentTaskSubmission(task.id, accepted);
    } catch (error) {
      setFormError(error.message || 'Decizia managerului nu a putut fi salvată.');
    } finally {
      setPendingResponseId('');
    }
  };

  const renderTask = (task) => {
    const status = task.status || (task.completed ? 'completed' : 'pending');
    const category = DEFAULT_CATEGORIES.find((item) => item.id === task.categoryId);
    const canPropose = canEditWorkspace && members.some((member) =>
      member.userId !== user?.id
      && (member.userId === task.createdBy || member.userId === task.assignedTo)
    );
    const canEditTask = isDemoWorkspaceAdmin
      || isDemoWorkspaceEditor
      || (!user?.isDemo && (isPlatformSuperAdmin || task.createdBy === user?.id));
    return (
      <View key={task.id} style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle}>{task.title}</Text>
          <Text style={[styles.priorityBadge, styles[`priority_${task.priority}`]]}>
            {PRIORITY_LABELS[task.priority] || 'Medie'}
          </Text>
        </View>
        {task.description ? <Text style={styles.cardDescription}>{task.description}</Text> : null}
        {category ? (
          <Text style={styles.cardMeta}>{category.icon} {category.name}</Text>
        ) : null}
        <Text style={styles.cardMeta}>
          Creat de {getMemberName(members, task.createdBy)}
          {task.assignedTo ? ` · Atribuit lui ${getMemberName(members, task.assignedTo)}` : ''}
        </Text>
        <Text style={styles.cardMeta}>Termen: {formatDate(task.dueDate)}</Text>
        {task.taskRecurrence && task.taskRecurrence !== 'none' ? (
          <Text style={styles.cardMeta}>
            Repetare: {task.taskRecurrence === 'daily'
              ? 'zilnic'
              : task.taskRecurrence === 'weekly'
              ? 'săptămânal'
              : task.taskRecurrence === 'monthly'
              ? 'lunar'
              : task.taskRecurrence === 'yearly'
              ? 'anual'
              : task.taskRecurrence === 'selected_dates'
              ? `datele selectate: ${(task.taskRecurrenceDates || []).join(', ')}`
              : `la fiecare ${task.taskRecurrenceInterval || 2} zile`}
          </Text>
        ) : null}
        <Text style={styles.cardMeta}>Status: {TASK_STATUS_LABELS[status]}</Text>
        {task.managerReviewStatus === 'pending' ? (
          <Text style={styles.reviewPending}>Așteaptă decizia managerului</Text>
        ) : null}
        {canEditTask ? (
          <TouchableOpacity
            style={styles.outlineButton}
            onPress={() => navigation.navigate('Home', {
              screen: 'AddTask',
              params: {
                scope: 'team',
                taskId: task.id,
                departmentId: task.departmentId,
              },
            })}
            accessibilityRole="button"
            accessibilityLabel={`Editează taskul ${task.title}`}
          >
            <Text style={styles.outlineButtonText}>Editează taskul</Text>
          </TouchableOpacity>
        ) : null}
        {canEditWorkspace && task.managerReviewStatus !== 'pending' ? (
          <View style={styles.statusOptions}>
            {TASK_STATUS_FILTERS.filter((option) => option.key !== 'all').map((option) => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.statusOption,
                  status === option.key && styles.statusOptionActive,
                ]}
                onPress={() => handleSetTaskStatus(task, option.key)}
                disabled={taskStatusBusy === task.id || status === option.key}
                accessibilityRole="button"
                accessibilityState={{ selected: status === option.key }}
              >
                <Text style={[
                  styles.statusOptionText,
                  status === option.key && styles.statusOptionTextActive,
                ]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        {canEditWorkspace && task.visibility === 'private' ? (
          <View style={styles.memberConfirmationRow}>
            <Text style={styles.cardMeta}>
              Confirmări membre: {Object.keys(task.memberConfirmations || {}).length}
              {task.assignedMemberIds?.length ? ` / ${task.assignedMemberIds.length}` : ''}
            </Text>
            {task.assignedMemberIds?.includes(user?.id) ? (
              <TouchableOpacity
                style={styles.acceptButton}
                onPress={() => confirmDepartmentTaskMember(task.id).catch((error) => setFormError(error.message))}
                disabled={Boolean(task.memberConfirmations?.[user.id])}
                accessibilityRole="button"
              >
                <Text style={styles.responseButtonText}>
                  {task.memberConfirmations?.[user.id] ? 'Confirmat de mine' : 'Confirm că am finalizat'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
        {canPropose ? (
          <TouchableOpacity
            style={styles.outlineButton}
            onPress={() => openProposal(task)}
            accessibilityRole="button"
            accessibilityLabel={`Propune modificarea task-ului ${task.title}`}
          >
            <Text style={styles.outlineButtonText}>Propune modificare</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  const renderMembers = () => members.map((member) => {
    const membership = departmentMemberships.find(
      (item) => item.departmentId === selectedDepartment.id && item.userId === member.userId
    );
    const isAdmin = platformSuperAdmins.some((admin) => admin.userId === member.userId);
    return (
      <View key={member.userId} style={styles.memberCard}>
        <View style={styles.memberAvatar}>
          <Text style={styles.memberAvatarText}>{member.displayName?.[0]?.toUpperCase() || 'U'}</Text>
        </View>
        <View style={styles.memberInfo}>
          <Text style={styles.memberName}>{member.displayName}</Text>
          <Text style={styles.memberMeta}>
            {isAdmin
              ? 'Super-administrator'
              : membership?.role === 'manager'
              ? 'Manager'
              : membership?.role === 'employee'
              ? 'Angajat'
              : membership?.role === 'secretary'
              ? 'Secretar'
              : membership?.role === 'accountant'
              ? 'Contabil'
              : membership?.role === 'student'
              ? 'Student'
              : 'Membru'}
          </Text>
          {member.email ? <Text style={styles.memberMeta}>{member.email}</Text> : null}
          {member.phone ? <Text style={styles.memberMeta}>{member.phone}</Text> : null}
        </View>
        {canManageMembers && member.userId !== user?.id ? (
          <TouchableOpacity
            style={styles.removeMemberButton}
            onPress={() => {
              setMemberError('');
              setMemberToRemove(member);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Elimină ${member.displayName} din departament`}
          >
            <Text style={styles.removeMemberText}>Elimină</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  });

  if (!myDepartments.length) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.heading}>Spațiul de lucru</Text>
          <EmptyState
            title="Nu ai departamente asociate"
            description={isPlatformSuperAdmin
              ? 'Creează organizația instituției pentru a configura departamentele.'
              : 'Accesul la Echipa se activează după ce administratorul te repartizează unui departament.'}
          />
          {isPlatformSuperAdmin ? renderAccessRequestPanel() : (
            <View style={styles.accessRequestPanel}>
              {ownPendingAccessRequest ? (
                <Text style={styles.cardMeta}>
                  Cererea ta a fost trimisă și așteaptă aprobarea administratorului.
                </Text>
              ) : (
                <>
                  <TextInput
                    style={styles.taskSearch}
                    value={accessRequestNote}
                    onChangeText={setAccessRequestNote}
                    placeholder="Mesaj opțional pentru administrator"
                    maxLength={500}
                    accessibilityLabel="Notă pentru cererea de repartizare"
                  />
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={handleSubmitAccessRequest}
                    disabled={accessRequestBusy}
                    accessibilityRole="button"
                  >
                    <Text style={styles.primaryButtonText}>
                      {accessRequestBusy ? 'Se trimite…' : 'Cere repartizarea într-un departament'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
              {accessRequestError ? <Text style={styles.errorText}>{accessRequestError}</Text> : null}
            </View>
          )}
          {isPlatformSuperAdmin && (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => {
                setFormError('');
                setCreateOrganizationVisible(true);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.primaryButtonText}>Creează organizația</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
        {isPlatformSuperAdmin && <Modal
          visible={createOrganizationVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setCreateOrganizationVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <ScrollView style={styles.modal} contentContainerStyle={styles.modalContent}>
              <Text style={styles.modalTitle}>Organizație nouă</Text>
              <Field
                label="Numele organizației"
                value={organizationName}
                onChangeText={setOrganizationName}
                placeholder="ex: Zona Industrială"
              />
              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setCreateOrganizationVisible(false)}
                >
                  <Text style={styles.cancelButtonText}>Anulează</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryButton, saving && styles.disabledButton]}
                  onPress={handleCreateOrganization}
                  disabled={saving}
                >
                  <Text style={styles.primaryButtonText}>
                    {saving ? 'Se creează…' : 'Creează'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </Modal>}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.heading}>Spațiul de lucru</Text>
            <Text style={styles.subtitle}>
              {organizations.find((organization) =>
                organization.id === selectedDepartment?.organizationId
              )?.name || 'Departamente și colaborare'}
            </Text>
          </View>
          {(isPlatformSuperAdmin || ['owner', 'admin'].includes(organizationRole) || currentMembership?.role === 'manager') ? (
            <Text style={styles.roleBadge}>
              {isPlatformSuperAdmin ? 'Super-admin' : ['owner', 'admin'].includes(organizationRole) ? 'Admin' : 'Manager'}
            </Text>
          ) : null}
        </View>

        {user?.isDemo ? (
          <View style={styles.demoNotice}>
            <Text style={styles.demoNoticeText}>
              {isDemoWorkspaceAdmin
                ? 'Administrator demo: poți gestiona local departamentele, membrii și taskurile fictive. Modificările nu se sincronizează cu alte conturi și nu trimit mesaje reale.'
                : isDemoWorkspaceEditor
                ? 'Cont demonstrativ de echipă: poți modifica local taskurile și stările departamentului. Modificările sunt fictive și nu se sincronizează cu alte conturi.'
                : 'Spațiu demonstrativ doar pentru vizualizare. Membrii, rolurile și taskurile sunt fictive; nu sunt conturi autentificate și nu se trimit mesaje reale.'}
            </Text>
          </View>
        ) : null}

        {isPlatformSuperAdmin ? renderAccessRequestPanel() : null}

        <View style={styles.privateCard}>
          <Text style={styles.privateTitle}>Spațiul tău privat</Text>
          <Text style={styles.privateText}>
            {tasks.length} task-uri personale rămân separate de activitățile departamentelor.
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.departmentList}
        >
          {myDepartments.map((department) => (
            <TouchableOpacity
              key={department.id}
              style={[
                styles.departmentChip,
                department.id === selectedDepartment.id && styles.departmentChipActive,
              ]}
              onPress={() => {
                setSelectedDepartmentId(department.id);
                setSelectedTab('tasks');
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: department.id === selectedDepartment.id }}
            >
              <Text
                style={[
                  styles.departmentChipText,
                  department.id === selectedDepartment.id && styles.departmentChipTextActive,
                ]}
              >
                {department.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.tabList}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, selectedTab === tab.key && styles.tabActive]}
              onPress={() => setSelectedTab(tab.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedTab === tab.key }}
            >
              <Text style={[styles.tabText, selectedTab === tab.key && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {selectedTab === 'tasks' ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Task-uri de departament ({visibleTasks.length})
              </Text>
              {canEditWorkspace && (
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={openAddTask}
                  accessibilityRole="button"
                  accessibilityLabel="Adaugă task de departament"
                >
                  <Text style={styles.primaryButtonText}>+ Task</Text>
                </TouchableOpacity>
              )}
            </View>
            <View style={styles.taskStats}>
              <Text style={styles.taskStat}>Așteaptă: {taskStats.pending}</Text>
              <Text style={styles.taskStat}>În lucru: {taskStats.in_progress}</Text>
              <Text style={styles.taskStat}>Finalizate: {taskStats.completed}</Text>
              <Text style={styles.taskStat}>Anulate: {taskStats.cancelled}</Text>
            </View>
            <TextInput
              style={styles.taskSearch}
              value={taskSearch}
              onChangeText={setTaskSearch}
              placeholder="Caută task după nume sau descriere"
              accessibilityLabel="Caută task-uri în departament"
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.taskFilterList}
            >
              {TASK_STATUS_FILTERS.map((filter) => (
                <TouchableOpacity
                  key={filter.key}
                  style={[
                    styles.taskFilterChip,
                    taskStatusFilter === filter.key && styles.taskFilterChipActive,
                  ]}
                  onPress={() => setTaskStatusFilter(filter.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: taskStatusFilter === filter.key }}
                >
                  <Text style={[
                    styles.taskFilterText,
                    taskStatusFilter === filter.key && styles.taskFilterTextActive,
                  ]}>
                    {filter.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
            {filteredTasks.length
              ? filteredTasks.map(renderTask)
              : <EmptyState title="Niciun task aici" description="Adaugă primul task al departamentului." />}
          </View>
        ) : null}

        {selectedTab === 'members' ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Membri ({members.length})</Text>
              {canManageMembers ? (
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={() => {
                    setMemberError('');
                    setMemberRole('member');
                    setAddMemberVisible(true);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Adaugă membru în departament"
                >
                  <Text style={styles.primaryButtonText}>+ Membru</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {members.length
              ? renderMembers()
              : <EmptyState title="Lista este goală" description="Membrii apar aici după ce administratorul îi asociază departamentului." />}
          </View>
        ) : null}

        {selectedTab === 'approvals' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Taskuri de aprobat ({pendingManagerTasks.length})
            </Text>
            {pendingManagerTasks.map((task) => (
              <View key={`submission-${task.id}`} style={styles.card}>
                <Text style={styles.cardTitle}>{task.title}</Text>
                {task.description ? (
                  <Text style={styles.cardDescription}>{task.description}</Text>
                ) : null}
                <Text style={styles.cardMeta}>
                  Trimis de super-admin · Termen: {formatDate(task.dueDate)}
                </Text>
                <View style={styles.responseRow}>
                  <TouchableOpacity
                    style={styles.acceptButton}
                    disabled={pendingResponseId === task.id}
                    onPress={() => handleReviewTaskSubmission(task, true)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.responseButtonText}>Acceptă taskul</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.declineButton}
                    disabled={pendingResponseId === task.id}
                    onPress={() => handleReviewTaskSubmission(task, false)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.responseButtonText}>Respinge</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
            <Text style={[styles.sectionTitle, { marginTop: 16 }]}>
              Modificări propuse ({pendingRequests.length})
            </Text>
            {pendingRequests.length ? pendingRequests.map((request) => {
              const task = departmentTasks.find((item) => item.id === request.taskId);
              return (
                <View key={request.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{task?.title || 'Task actualizat'}</Text>
                  <Text style={styles.cardMeta}>
                    Propus de {getMemberName(members, request.requesterId)} · {formatDate(request.createdAt)}
                  </Text>
                  {Object.entries(request.proposedChanges).map(([key, value]) => (
                    <Text key={key} style={styles.proposedValue}>
                      {key}: {value}
                    </Text>
                  ))}
                  {canEditWorkspace && (
                    <View style={styles.responseRow}>
                      <TouchableOpacity
                        style={styles.acceptButton}
                        disabled={pendingResponseId === request.id}
                        onPress={() => handleResponse(request, true)}
                      >
                        <Text style={styles.responseButtonText}>Acceptă</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.declineButton}
                        disabled={pendingResponseId === request.id}
                        onPress={() => handleResponse(request, false)}
                      >
                        <Text style={styles.responseButtonText}>Respinge</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            }) : (
              <EmptyState
                title="Nu ai modificări în așteptare"
                description="Propunerile de modificare ale colegilor apar aici după trimitere."
              />
            )}
          </View>
        ) : null}

        {selectedTab === 'activity' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Jurnal de activitate</Text>
            {activity.length ? activity.map((entry) => (
              <View key={entry.id} style={styles.activityRow}>
                <View style={styles.activityDot} />
                <View style={styles.activityInfo}>
                  <Text style={styles.activityTitle}>
                    {ACTION_LABELS[entry.action] || entry.action}
                  </Text>
                  <Text style={styles.cardMeta}>
                    {entry.actorName || getMemberName(members, entry.actorId)} · {formatDate(entry.createdAt)}
                  </Text>
                  {entry.details?.title || entry.details?.taskTitle ? (
                    <Text style={styles.cardMeta}>
                      {entry.details.title || entry.details.taskTitle}
                    </Text>
                  ) : null}
                </View>
              </View>
            )) : (
              <EmptyState title="Jurnalul este gol" description="Acțiunile din departament vor apărea aici." />
            )}
          </View>
        ) : null}

        {selectedTab === 'messages' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Mesagerie departament</Text>
            <View style={styles.card}>
              <Text style={styles.fieldLabel}>Conversație nouă</Text>
              <TextInput
                style={styles.taskSearch}
                value={newConversationTitle}
                onChangeText={setNewConversationTitle}
                placeholder="Numele conversației"
                maxLength={120}
              />
              <TouchableOpacity
                style={[styles.primaryButton, { marginTop: 8 }]}
                onPress={handleCreateConversation}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>Creează conversație de grup</Text>
              </TouchableOpacity>
            </View>
            {conversations.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {conversations.map((conversation) => (
                  <TouchableOpacity
                    key={conversation.id}
                    style={[
                      styles.departmentChip,
                      selectedConversationId === conversation.id && styles.departmentChipActive,
                    ]}
                    onPress={() => {
                      setSelectedConversationId(conversation.id);
                      setMessages([]);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={[
                      styles.departmentChipText,
                      selectedConversationId === conversation.id && styles.departmentChipTextActive,
                    ]}>
                      {conversation.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <EmptyState title="Nicio conversație" description="Creează prima conversație pentru departament." />
            )}
            {messageError ? <Text style={styles.errorText}>{messageError}</Text> : null}
            {selectedConversationId ? (
              <View style={styles.card}>
                {messages.map((message) => (
                  <View key={message.id} style={styles.messageRow}>
                    <Text style={styles.cardDescription}>{message.body}</Text>
                    <Text style={styles.cardMeta}>
                      {formatDate(message.created_at)}
                      {message.edited_at ? ' · editat' : ''}
                    </Text>
                    {message.sender_id === user?.id ? (
                      <View style={styles.responseRow}>
                        <TouchableOpacity
                          style={styles.declineButton}
                          onPress={() => deleteWorkspaceMessage(message.id)
                            .then(() => setMessages((current) =>
                              current.filter((item) => item.id !== message.id)
                            ))
                            .catch((error) => setMessageError(error.message))}
                          accessibilityRole="button"
                        >
                          <Text style={styles.responseButtonText}>Șterge</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                ))}
                <TextInput
                  style={[styles.taskSearch, { marginTop: 10 }]}
                  value={messageDraft}
                  onChangeText={setMessageDraft}
                  placeholder="Scrie un mesaj..."
                  multiline
                  maxLength={5000}
                />
                <TouchableOpacity
                  style={[styles.primaryButton, { marginTop: 8 }]}
                  onPress={handleSendMessage}
                  accessibilityRole="button"
                >
                  <Text style={styles.primaryButtonText}>Trimite</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={addMemberVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddMemberVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modal} contentContainerStyle={styles.modalContent}>
            <Text style={styles.modalTitle}>Adaugă membru</Text>
            <Text style={styles.modalSubtitle}>
              {user?.isDemo
                ? 'Date fictive pentru demonstrație; folosește adrese care se termină în .invalid.'
                : 'Contul trebuie să existe deja. Nu se trimite invitație sau email din această etapă.'}
            </Text>
            <Field
              label="Email"
              value={memberEmail}
              onChangeText={setMemberEmail}
              placeholder="nume@example.com"
            />
            {['owner', 'admin'].includes(organizationRole) || isPlatformSuperAdmin ? (
              <>
                <Text style={styles.fieldLabel}>Rol în departament</Text>
                <View style={styles.priorityList}>
                  {[
                    { key: 'member', label: 'Membru' },
                    { key: 'employee', label: 'Angajat' },
                    { key: 'secretary', label: 'Secretar' },
                    { key: 'accountant', label: 'Contabil' },
                    { key: 'student', label: 'Student' },
                    { key: 'manager', label: 'Manager' },
                  ].map((item) => (
                    <TouchableOpacity
                      key={item.key}
                      style={[
                        styles.priorityOption,
                        memberRole === item.key && styles.priorityOptionActive,
                      ]}
                      onPress={() => setMemberRole(item.key)}
                    >
                      <Text style={[
                        styles.priorityOptionText,
                        memberRole === item.key && styles.priorityOptionTextActive,
                      ]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}
            {memberError ? <Text style={styles.errorText}>{memberError}</Text> : null}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setAddMemberVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Anulează</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryButton, memberSaving && styles.disabledButton]}
                onPress={handleAddMember}
                disabled={memberSaving}
              >
                <Text style={styles.primaryButtonText}>
                  {memberSaving ? 'Se adaugă…' : 'Adaugă'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={Boolean(memberToRemove)}
        transparent
        animationType="fade"
        onRequestClose={() => setMemberToRemove(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>Elimini membrul?</Text>
            <Text style={styles.modalSubtitle}>
              {memberToRemove?.displayName} nu va mai putea accesa acest departament.
            </Text>
            {memberError ? <Text style={styles.errorText}>{memberError}</Text> : null}
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setMemberToRemove(null)}
              >
                <Text style={styles.cancelButtonText}>Anulează</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.declineButton, memberSaving && styles.disabledButton]}
                onPress={handleRemoveMember}
                disabled={memberSaving}
              >
                <Text style={styles.responseButtonText}>
                  {memberSaving ? 'Se elimină…' : 'Elimină'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={proposalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setProposalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView style={styles.modal} contentContainerStyle={styles.modalContent}>
            <Text style={styles.modalTitle}>Propune o modificare</Text>
            <Text style={styles.modalSubtitle}>
              Task-ul rămâne neschimbat până când un membru responsabil aprobă propunerea.
            </Text>
            <Text style={styles.fieldLabel}>Aprobarea va fi cerută de la</Text>
            <View style={styles.priorityList}>
              {members.filter((member) => member.userId === selectedTask?.createdBy
                || member.userId === selectedTask?.assignedTo
              ).filter((member) => member.userId !== user?.id).map((member) => (
                <TouchableOpacity
                  key={member.userId}
                  style={[
                    styles.priorityOption,
                    selectedTargetUserId === member.userId && styles.priorityOptionActive,
                  ]}
                  onPress={() => setSelectedTargetUserId(member.userId)}
                >
                  <Text style={[
                    styles.priorityOptionText,
                    selectedTargetUserId === member.userId && styles.priorityOptionTextActive,
                  ]}>
                    {member.displayName}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Field label="Titlu" value={title} onChangeText={setTitle} placeholder="Titlu" />
            <Field
              label="Descriere"
              value={description}
              onChangeText={setDescription}
              placeholder="Descriere"
              multiline
            />
            <Text style={styles.fieldLabel}>Prioritate</Text>
            <View style={styles.priorityList}>
              {PRIORITIES.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.priorityOption, priority === item.key && styles.priorityOptionActive]}
                  onPress={() => setPriority(item.key)}
                >
                  <Text style={[
                    styles.priorityOptionText,
                    priority === item.key && styles.priorityOptionTextActive,
                  ]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelButton} onPress={() => setProposalVisible(false)}>
                <Text style={styles.cancelButtonText}>Anulează</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryButton, saving && styles.disabledButton]}
                onPress={handleSubmitProposal}
                disabled={saving}
              >
                <Text style={styles.primaryButtonText}>{saving ? 'Se trimite…' : 'Trimite spre aprobare'}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  content: { padding: 18, paddingBottom: 36 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  heading: { color: '#2C3E6B', fontSize: 24, fontWeight: '800' },
  subtitle: { color: '#7B8AB8', fontSize: 13, marginTop: 4 },
  roleBadge: {
    color: '#3657D6',
    backgroundColor: '#E4EAFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 11,
    fontWeight: '800',
  },
  demoNotice: {
    backgroundColor: '#FFF3D6',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  demoNoticeText: { color: '#7B5314', fontSize: 12, lineHeight: 18 },
  privateCard: {
    backgroundColor: '#E8EEFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#4A6CF7',
  },
  privateTitle: { color: '#2C3E6B', fontWeight: '800', fontSize: 14 },
  privateText: { color: '#64749B', fontSize: 12, lineHeight: 18, marginTop: 4 },
  departmentList: { gap: 8, paddingBottom: 12 },
  departmentChip: {
    backgroundColor: '#fff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DCE4F7',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  departmentChipActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  departmentChipText: { color: '#627397', fontSize: 12, fontWeight: '700' },
  departmentChipTextActive: { color: '#fff' },
  tabList: {
    flexDirection: 'row',
    backgroundColor: '#E4EAF8',
    borderRadius: 13,
    padding: 4,
    marginBottom: 18,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10 },
  tabActive: { backgroundColor: '#fff' },
  tabText: { color: '#7786A7', fontSize: 11, fontWeight: '700' },
  tabTextActive: { color: '#3657D6' },
  section: { gap: 12 },
  taskStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  taskStat: {
    color: '#425FBD',
    backgroundColor: '#E8EEFF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 11,
    fontWeight: '700',
  },
  taskSearch: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D0D8F0',
    borderRadius: 11,
    color: '#2C3E6B',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  taskFilterList: { gap: 8, paddingVertical: 2 },
  taskFilterChip: {
    borderWidth: 1,
    borderColor: '#D0D8F0',
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  taskFilterChipActive: { backgroundColor: '#4A6CF7', borderColor: '#4A6CF7' },
  taskFilterText: { color: '#627397', fontSize: 11, fontWeight: '700' },
  taskFilterTextActive: { color: '#fff' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 2,
  },
  sectionTitle: { color: '#2C3E6B', fontSize: 17, fontWeight: '800', marginBottom: 2 },
  primaryButton: {
    backgroundColor: '#4A6CF7',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 15,
    shadowColor: '#20345E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  cardTitle: { color: '#2C3E6B', fontSize: 15, fontWeight: '800', flex: 1 },
  cardDescription: { color: '#66769A', fontSize: 13, lineHeight: 19, marginTop: 8 },
  messageRow: {
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1FB',
    paddingVertical: 10,
  },
  cardMeta: { color: '#8B98B2', fontSize: 11, lineHeight: 17, marginTop: 6 },
  reviewPending: { color: '#A56A00', fontSize: 12, fontWeight: '700', marginTop: 8 },
  priorityBadge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, fontSize: 10, fontWeight: '700' },
  priority_low: { backgroundColor: '#E8F7EF', color: '#22864E' },
  priority_medium: { backgroundColor: '#EEF1FA', color: '#66769A' },
  priority_high: { backgroundColor: '#FFF0EB', color: '#C74B34' },
  statusOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  statusOption: {
    borderWidth: 1,
    borderColor: '#D0D8F0',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  statusOptionActive: { backgroundColor: '#3657D6', borderColor: '#3657D6' },
  statusOptionText: { color: '#627397', fontSize: 10, fontWeight: '700' },
  statusOptionTextActive: { color: '#fff' },
  memberConfirmationRow: { gap: 8, marginTop: 10 },
  outlineButton: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#CBD6F1',
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginTop: 12,
  },
  outlineButtonText: { color: '#425FBD', fontWeight: '700', fontSize: 11 },
  emptyState: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
  },
  emptyTitle: { color: '#2C3E6B', fontWeight: '800', fontSize: 14, textAlign: 'center' },
  emptyDescription: { color: '#7B8AB8', fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 6 },
  memberCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E6ECFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: { color: '#425FBD', fontSize: 16, fontWeight: '800' },
  memberInfo: { flex: 1 },
  memberName: { color: '#2C3E6B', fontWeight: '800', fontSize: 13 },
  memberMeta: { color: '#8290AD', fontSize: 11, marginTop: 3 },
  removeMemberButton: {
    borderWidth: 1,
    borderColor: '#F1D3D0',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
  },
  removeMemberText: { color: '#C74B34', fontSize: 10, fontWeight: '700' },
  proposedValue: { color: '#536587', fontSize: 12, marginTop: 6 },
  responseRow: { flexDirection: 'row', gap: 9, marginTop: 14 },
  acceptButton: { backgroundColor: '#27AE60', padding: 10, borderRadius: 9, flex: 1, alignItems: 'center' },
  declineButton: { backgroundColor: '#E74C3C', padding: 10, borderRadius: 9, flex: 1, alignItems: 'center' },
  responseButtonText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  activityRow: { backgroundColor: '#fff', borderRadius: 14, padding: 13, flexDirection: 'row', gap: 10 },
  activityDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#4A6CF7', marginTop: 4 },
  activityInfo: { flex: 1 },
  activityTitle: { color: '#2C3E6B', fontWeight: '800', fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 38, 63, 0.48)',
    justifyContent: 'flex-end',
  },
  modal: {
    maxHeight: '90%',
    backgroundColor: '#F8FAFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  modalContent: { padding: 20, paddingBottom: 28 },
  confirmCard: {
    backgroundColor: '#F8FAFF',
    borderRadius: 20,
    margin: 20,
    padding: 20,
  },
  modalTitle: { color: '#2C3E6B', fontSize: 20, fontWeight: '800', marginBottom: 6 },
  modalSubtitle: { color: '#7786A7', fontSize: 12, lineHeight: 18, marginBottom: 14 },
  field: { marginTop: 12 },
  fieldLabel: { color: '#58698E', fontSize: 12, fontWeight: '700', marginBottom: 7 },
  input: {
    backgroundColor: '#fff',
    borderColor: '#DCE4F7',
    borderWidth: 1,
    borderRadius: 11,
    minHeight: 46,
    paddingHorizontal: 13,
    color: '#2C3E6B',
    fontSize: 14,
  },
  multilineInput: { minHeight: 86, paddingTop: 12 },
  priorityList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 5, marginBottom: 8 },
  priorityOption: {
    borderWidth: 1,
    borderColor: '#DCE4F7',
    borderRadius: 14,
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  priorityOptionActive: { backgroundColor: '#E6ECFF', borderColor: '#4A6CF7' },
  priorityOptionText: { color: '#7584A3', fontSize: 11, fontWeight: '700' },
  priorityOptionTextActive: { color: '#3657D6' },
  errorText: { color: '#C0392B', fontSize: 12, lineHeight: 18, marginTop: 8 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 16 },
  cancelButton: {
    borderWidth: 1,
    borderColor: '#CBD6F1',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  cancelButtonText: { color: '#637398', fontSize: 12, fontWeight: '700' },
  disabledButton: { opacity: 0.65 },
});
