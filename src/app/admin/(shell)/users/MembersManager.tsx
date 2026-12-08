'use client';

import { UserMinus, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import adminStyles from '@/app/admin/admin.module.css';
import { Badge } from '@/components/ui/Badge';
import { Button, IconButton } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select } from '@/components/ui/Field';
import { Card, TableWrap } from '@/components/ui/Surface';
import { useToast } from '@/components/ui/Toast';
import { apiRequest, type ClientApiError } from '@/lib/clientApi';
import { formatDate, formatDateTime, ROLE_DESCRIPTION, ROLE_LABEL, ROLES, type Role } from '@/lib/domain';

interface MemberRow {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  lastLoginAt: string | null;
  createdAt: string;
}

function AddMemberDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('EDITOR');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/members', { json: { email, name: name || null, role } });
      toast.success(`${email} added as ${ROLE_LABEL[role].toLowerCase()}`);
      setEmail('');
      setName('');
      onClose();
      router.refresh();
    } catch (caught) {
      setError((caught as ClientApiError).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={saving}
      title="Add member"
      description="They get access the first time they sign in with this e-mail address."
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>Add member</Button>
        </>
      }
    >
      <Field label="E-mail" error={error}>
        {(props) => <Input {...props} type="email" required autoFocus value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@bamx.com" />}
      </Field>
      <Field label="Name" optional>
        {(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} />}
      </Field>
      <Field label="Role" hint={ROLE_DESCRIPTION[role]}>
        {(props) => (
          <Select {...props} value={role} onChange={(event) => setRole(event.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABEL[r]}</option>
            ))}
          </Select>
        )}
      </Field>
    </Dialog>
  );
}

export function MembersManager({ members, currentMemberId }: { members: MemberRow[]; currentMemberId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<MemberRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const changeRole = async (member: MemberRow, role: Role) => {
    setBusy(member.id);
    try {
      await apiRequest(`/api/members/${member.id}`, { method: 'PATCH', json: { role } });
      toast.success(`${member.name ?? member.email} is now ${ROLE_LABEL[role].toLowerCase()}`);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(removing.id);
    try {
      await apiRequest(`/api/members/${removing.id}`, { method: 'DELETE' });
      toast.success(`${removing.email} removed`);
      setRemoving(null);
      router.refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={adminStyles.stack}>
      <div className={adminStyles.row} style={{ justifyContent: 'space-between' }}>
        <p className={adminStyles.muted}>{members.length} {members.length === 1 ? 'member' : 'members'}</p>
        <Button variant="primary" icon={<UserPlus />} onClick={() => setAdding(true)}>Add member</Button>
      </div>
      <Card>
        <TableWrap label="Members">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col">Role</th>
              <th scope="col">Last sign-in</th>
              <th scope="col">Added</th>
              <th scope="col"><span className="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id}>
                <td>
                  <strong>{member.name ?? member.email}</strong> {member.id === currentMemberId && <Badge tone="accent">You</Badge>}
                  <div className={adminStyles.muted} style={{ fontSize: 12 }}>{member.email}</div>
                </td>
                <td>
                  <label className="visually-hidden" htmlFor={`role-${member.id}`}>Role of {member.email}</label>
                  <Select id={`role-${member.id}`} value={member.role} disabled={busy === member.id} onChange={(event) => changeRole(member, event.target.value as Role)} style={{ width: 130, height: 34 }}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                    ))}
                  </Select>
                </td>
                <td>{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : <span className={adminStyles.muted}>Never</span>}</td>
                <td>{formatDate(member.createdAt)}</td>
                <td style={{ textAlign: 'right' }}>
                  <IconButton label={`Remove ${member.email}`} size="sm" variant="dangerGhost" disabled={member.id === currentMemberId} onClick={() => setRemoving(member)}>
                    <UserMinus />
                  </IconButton>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      <Card padded>
        <h2 className={adminStyles.sectionTitle}>Roles</h2>
        <dl className={adminStyles.stack} style={{ marginTop: 12 }}>
          {ROLES.map((role) => (
            <div key={role}>
              <dt><strong>{ROLE_LABEL[role]}</strong></dt>
              <dd className={adminStyles.muted} style={{ margin: 0 }}>{ROLE_DESCRIPTION[role]}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <AddMemberDialog open={adding} onClose={() => setAdding(false)} />
      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        busy={busy !== null}
        title="Remove member?"
        description={removing && <><strong>{removing.email}</strong> will lose access to the workspace. Their publications stay in the shared library.</>}
        footer={
          <>
            <Button onClick={() => setRemoving(null)} disabled={busy !== null}>Cancel</Button>
            <Button variant="danger" loading={busy !== null} onClick={remove}>Remove</Button>
          </>
        }
      />
    </div>
  );
}
