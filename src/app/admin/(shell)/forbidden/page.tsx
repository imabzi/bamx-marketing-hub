import { ShieldAlert } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Surface';
import { ROLE_LABEL } from '@/lib/domain';
import { requireMember } from '@/lib/session';

export const metadata = { title: 'Not permitted' };

export default async function ForbiddenPage() {
  const member = await requireMember();
  return (
    <EmptyState
      icon={<ShieldAlert />}
      title="You don’t have access to this page"
      text={`Your role is ${ROLE_LABEL[member.role]}. Ask a workspace admin if you need more access.`}
      action={<ButtonLink href="/admin">Back to dashboard</ButtonLink>}
    />
  );
}
