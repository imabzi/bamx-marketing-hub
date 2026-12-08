import { publicBaseUrl } from '@/lib/publicData';
import { getWorkspace, requireMember } from '@/lib/session';
import { AdminShell } from '../AdminShell';

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const workspace = await getWorkspace();
  return (
    <AdminShell
      workspaceName={workspace.name}
      publicBaseUrl={publicBaseUrl(workspace)}
      user={{ name: member.name, email: member.email, role: member.role }}
      permissions={member.permissions}
    >
      {children}
    </AdminShell>
  );
}
