/**
 * The original demo login, kept so judges can still sign in without making an account. Its first
 * sign-in creates it as an administrator and gives it everything made before accounts existed
 * (SignIn use case). It is a normal account after that. Shown on the login page.
 */
export const DEMO_ACCOUNT = {
  email: 'aina@muat.my',
  password: 'muat2026',
  name: 'Aina Rahman',
} as const
