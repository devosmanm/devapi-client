export type User = { id: string; email: string; createdAt: string };

export type Workspace = {
  id: string;
  name: string;
  role: 'OWNER';
  createdAt: string;
};

export type CurrentSession = { user: User; workspaces: Workspace[] };

export type Credentials = { email: string; password: string };
