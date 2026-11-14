"use client";

import { createContext, useContext } from "react";

const PublicationContext = createContext(false);

export function PublicationProvider({ children }: { children: React.ReactNode }) {
  return <PublicationContext.Provider value={true}>{children}</PublicationContext.Provider>;
}

export function usePublication() {
  return useContext(PublicationContext);
}
