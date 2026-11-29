import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string;
      invertSwipe: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    username?: string;
    invertSwipe?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    username?: string;
    invertSwipe?: boolean;
  }
}
