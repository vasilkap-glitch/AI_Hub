// Roles by rank: a higher role has all the rights of the lower ones.
const ROLE_RANKS = { employee: 1, manager: 2, reviewer: 3, admin: 4 }

// "At least": hasRole(profile, 'manager') is true for manager, reviewer and admin.
// user is anything with a role: a profile, or { role }. No user or an unknown role gives false.
// This only decides what the interface shows; the database enforces the real rules.
export function hasRole(user, role) {
  return (ROLE_RANKS[user?.role] ?? 0) >= ROLE_RANKS[role]
}
