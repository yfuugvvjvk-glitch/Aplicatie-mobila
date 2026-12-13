export const DEMO_TEST_PASSWORD = '12345678';

export const DEMO_TEST_ACCOUNTS = [
  {
    id: 'demo-account-admin',
    username: 'admin',
    email: '',
    name: 'Administrator demo',
    role: 'admin',
    departmentIds: ['demo-dept-secretariat', 'demo-dept-hr', 'demo-dept-students', 'demo-dept-finance'],
  },
  {
    id: 'demo-device',
    username: 'demo',
    email: 'demo@demo.invalid',
    name: 'Utilizator demo',
    role: 'demo',
    departmentIds: ['demo-dept-secretariat', 'demo-dept-hr', 'demo-dept-students', 'demo-dept-finance'],
  },
  {
    id: 'demo-account-tester-one',
    username: 'tester1',
    email: 'tester1@demo.invalid',
    name: 'Tester 1',
    role: 'employee',
    departmentIds: [],
  },
  {
    id: 'demo-account-tester-two',
    username: 'tester2',
    email: 'tester2@demo.invalid',
    name: 'Tester 2',
    role: 'employee',
    departmentIds: [],
  },
];

export function getDemoAccountById(userId) {
  return DEMO_TEST_ACCOUNTS.find((account) => account.id === userId) || null;
}

export function authenticateDemoAccount(identifier, password) {
  const normalized = String(identifier || '').trim().toLowerCase();
  return DEMO_TEST_ACCOUNTS.find((account) =>
    (account.username === normalized || (account.email && account.email.toLowerCase() === normalized))
      && password === DEMO_TEST_PASSWORD
  ) || null;
}
