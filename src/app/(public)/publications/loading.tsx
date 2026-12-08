import styles from '../site.module.css';

/** Library skeleton: same geometry as the real grid, so nothing jumps when covers arrive. */
export default function PublicationsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading publications">
      <header className={styles.libraryHero}>
        <p className={styles.eyebrow}>Digital publications</p>
        <h1>Publications</h1>
      </header>
      <div className={styles.library}>
        <div className={styles.filters} style={{ minHeight: 80 }} />
        <ul className={styles.grid}>
          {Array.from({ length: 8 }, (_, index) => (
            <li key={index}>
              <span className={`${styles.pubCover} ${styles.skeleton}`} style={{ display: 'block' }} />
              <span className={styles.skeleton} style={{ display: 'block', height: 22, width: '70%', marginTop: 22 }} />
              <span className={styles.skeleton} style={{ display: 'block', height: 14, width: '40%', marginTop: 10 }} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
