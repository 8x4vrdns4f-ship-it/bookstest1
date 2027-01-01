import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { usePartnerRoles } from "@/hooks/usePartner";
import AdminLayout from "./AdminLayout";

/** Partners section only: full admins and partner managers. The data and
 *  actions behind it check the role again in the database and on the server. */
export default function PartnerAdminGuard({ children }: { children: ReactNode }) {
  const { loading, userId, isAdmin, isManager } = usePartnerRoles();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">Loading…</div>;
  }
  if (!userId) return <Navigate to="/auth?next=/admin/partners" replace />;
  if (!isAdmin && !isManager) return <Navigate to="/dashboard" replace />;
  return <AdminLayout partnersOnly={!isAdmin}>{children}</AdminLayout>;
}
