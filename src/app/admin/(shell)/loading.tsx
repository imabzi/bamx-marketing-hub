import { Skeleton } from '@/components/ui/Surface';

/** Shown while an admin page's data loads. */
export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton width={120} height={12} />
      <Skeleton width={320} height={36} style={{ marginTop: 12 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 22, marginTop: 36 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i}>
            <Skeleton height={280} />
            <Skeleton width="70%" height={14} style={{ marginTop: 14 }} />
            <Skeleton width="40%" height={12} style={{ marginTop: 8 }} />
          </div>
        ))}
      </div>
    </div>
  );
}
