export type User = {
  id: string;
  email: string;
  createdAt: string;
  /** True once the address was confirmed with a link sent to it. */
  emailVerified?: boolean;
  /** True while a code from the email is asked for after the password. */
  twoFactorEnabled?: boolean;
};

export type Workspace = {
  id: string;
  name: string;
  role: 'OWNER';
  createdAt: string;
};

export type CurrentSession = {
  user: User;
  workspaces: Workspace[];
  /** What this server does about email, so the app offers only what can work. */
  email?: { enabled: boolean; verificationRequired: boolean };
};

export type Credentials = { email: string; password: string };

/** The password was right, and either that was enough or a code is still needed. */
export type SignInResult =
  { user: User } | { twoFactorRequired: true; challenge: string; codeSent: boolean };

/** True while the account may only confirm its address. The server enforces this itself. */
export const mustConfirmEmail = (session: CurrentSession) =>
  session.email?.verificationRequired === true && session.user.emailVerified === false;
