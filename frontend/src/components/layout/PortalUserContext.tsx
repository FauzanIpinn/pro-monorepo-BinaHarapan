"use client";

import { createContext, useContext } from "react";
import type { AuthUser } from "@/lib/types";

const PortalUserContext = createContext<AuthUser | null>(null);

export function PortalUserProvider({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  return (
    <PortalUserContext.Provider value={user}>
      {children}
    </PortalUserContext.Provider>
  );
}

export function usePortalUser(): AuthUser {
  const user = useContext(PortalUserContext);
  if (!user) {
    throw new Error("usePortalUser harus digunakan di dalam PortalUserProvider.");
  }
  return user;
}
