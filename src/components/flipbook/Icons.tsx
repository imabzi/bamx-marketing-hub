import type { SVGProps } from 'react';

const Icon = ({ children, ...props }: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    {children}
  </svg>
);

export const ArrowLeftIcon = (props: SVGProps<SVGSVGElement>) => <Icon {...props}><path d="m15 18-6-6 6-6"/></Icon>;
export const ArrowRightIcon = (props: SVGProps<SVGSVGElement>) => <Icon {...props}><path d="m9 18 6-6-6-6"/></Icon>;
export const ZoomInIcon = (props: SVGProps<SVGSVGElement>) => <Icon {...props}><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M11 8v6M8 11h6"/></Icon>;
export const ZoomOutIcon = (props: SVGProps<SVGSVGElement>) => <Icon {...props}><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M8 11h6"/></Icon>;
export const ExpandIcon = (props: SVGProps<SVGSVGElement>) => <Icon {...props}><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></Icon>;
export const ResetIcon = (props: SVGProps<SVGSVGElement>) => <Icon {...props}><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></Icon>;
export const CloseIcon = (props: SVGProps<SVGSVGElement>) => <Icon {...props}><path d="m6 6 12 12M18 6 6 18"/></Icon>;
