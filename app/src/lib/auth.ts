import type { NextAuthOptions } from "next-auth";
import type { Adapter, AdapterUser, VerificationToken } from "next-auth/adapters";
import EmailProvider from "next-auth/providers/email";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "./db";

function vouchardAdapter(): Adapter {
  return {
    async createUser(user: Omit<AdapterUser, "id">) {
      const ws = await prisma.workspace.create({
        data: {
          name: `${user.email.split("@")[0]}'s Workspace`,
          defaultOwnerEmail: user.email,
        },
      });
      const created = await prisma.user.create({
        data: { email: user.email, workspaceId: ws.id },
      });
      return {
        id: created.id,
        email: created.email,
        emailVerified: new Date(),
        workspaceId: created.workspaceId,
      } as AdapterUser & { workspaceId: string };
    },
    async getUser(id: string) {
      const u = await prisma.user.findUnique({ where: { id } });
      if (!u) return null;
      return { id: u.id, email: u.email, emailVerified: u.createdAt, workspaceId: u.workspaceId } as AdapterUser;
    },
    async getUserByEmail(email: string) {
      const u = await prisma.user.findUnique({ where: { email } });
      if (!u) return null;
      return { id: u.id, email: u.email, emailVerified: u.createdAt, workspaceId: u.workspaceId } as AdapterUser;
    },
    async getUserByAccount() {
      return null;
    },
    async updateUser(user) {
      const u = await prisma.user.findUnique({ where: { id: user.id } });
      if (!u) throw new Error("User not found");
      return { id: u.id, email: u.email, emailVerified: new Date(), workspaceId: u.workspaceId } as AdapterUser;
    },
    async createVerificationToken(data: VerificationToken) {
      const created = await prisma.magicLinkToken.create({
        data: {
          identifier: data.identifier,
          token: data.token,
          expires: data.expires,
        },
      });
      return created;
    },
    async useVerificationToken({ identifier, token }: { identifier: string; token: string }) {
      try {
        const deleted = await prisma.magicLinkToken.delete({
          where: { identifier_token: { identifier, token } },
        });
        return deleted;
      } catch {
        return null;
      }
    },
  };
}

export const authOptions: NextAuthOptions = {
  adapter: vouchardAdapter(),
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
    verifyRequest: "/verify",
  },
  providers: [
    EmailProvider({
      from: process.env.EMAIL_FROM || "Vouchard <noreply@vouchard.com>",
      async sendVerificationRequest({ identifier, url }) {
        const resendKey = process.env.RESEND_API_KEY;
        if (!resendKey) {
          console.log(`\n[Vouchard Magic Link] ${identifier} -> ${url}\n`);
          return;
        }
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || "Vouchard <noreply@vouchard.com>",
            to: [identifier],
            subject: "Sign in to Vouchard",
            html: `<p>Click to sign in to Vouchard:</p><p><a href="${url}">${url}</a></p>`,
          }),
        });
        if (!res.ok) {
          throw new Error(`Resend error: ${res.status}`);
        }
      },
    }),
    // Dev convenience provider when running locally without SMTP
    ...(process.env.NODE_ENV !== "production"
      ? [
          CredentialsProvider({
            id: "dev-login",
            name: "Dev Quick Login",
            credentials: { email: { label: "Email", type: "email" } },
            async authorize(credentials) {
              const email = credentials?.email?.trim().toLowerCase();
              if (!email) return null;
              let user = await prisma.user.findUnique({ where: { email } });
              if (!user) {
                const ws = await prisma.workspace.create({
                  data: {
                    name: `${email.split("@")[0]}'s Workspace`,
                    defaultOwnerEmail: email,
                  },
                });
                user = await prisma.user.create({
                  data: { email, workspaceId: ws.id },
                });
              }
              return { id: user.id, email: user.email, workspaceId: user.workspaceId };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.workspaceId = (user as { workspaceId?: string }).workspaceId;
      }
      if (!token.workspaceId && token.email) {
        const dbUser = await prisma.user.findUnique({ where: { email: token.email } });
        if (dbUser) {
          token.userId = dbUser.id;
          token.workspaceId = dbUser.workspaceId;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.userId || "");
        session.user.workspaceId = String(token.workspaceId || "");
      }
      return session;
    },
  },
};
