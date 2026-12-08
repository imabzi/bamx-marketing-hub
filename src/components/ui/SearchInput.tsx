import { Search } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';
import styles from './ui.module.css';

export function SearchInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={`${styles.search} ${className ?? ''}`}>
      <Search aria-hidden="true" />
      <input type="search" className={styles.control} {...props} />
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; icon: React.ReactNode }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div className={styles.segmented} role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className={styles.segment} aria-pressed={value === option.value} aria-label={option.label} title={option.label} onClick={() => onChange(option.value)}>
          {option.icon}
        </button>
      ))}
    </div>
  );
}
