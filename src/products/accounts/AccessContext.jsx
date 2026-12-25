import { createContext, useContext } from "react";
/** Who is using the app and what they may do. With no provider (and for owners) everything is allowed. */
export const AccessContext = createContext({ access: { owner: true, permissions: {} }, can: () => true });
export const useAccess = () => useContext(AccessContext);
