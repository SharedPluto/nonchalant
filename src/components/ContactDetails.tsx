import { BUSINESS_CONTACT } from '@/data/contact';

interface ContactDetailsProps {
  variant?: 'light' | 'dark';
  className?: string;
}

export default function ContactDetails({ variant = 'light', className = '' }: ContactDetailsProps) {
  const muted = 'text-[var(--nc-grey)]';
  const heading = variant === 'dark' ? 'text-[var(--nc-cream)]' : 'text-[var(--nc-text)]';
  const hover = variant === 'dark' ? 'hover:text-[var(--nc-lime)]' : 'hover:text-[var(--nc-purple)]';

  return (
    <address className={`not-italic ${className}`}>
      <p className={`text-sm font-medium ${heading}`}>{BUSINESS_CONTACT.name}</p>
      <p className={`mt-2 text-sm leading-relaxed ${muted}`}>{BUSINESS_CONTACT.displayAddress}</p>
      <div className="mt-3 space-y-2">
        <a
          href={`mailto:${BUSINESS_CONTACT.email}`}
          className={`block break-words text-sm ${muted} ${hover} transition-colors`}
        >
          {BUSINESS_CONTACT.email}
        </a>
        <a
          href={BUSINESS_CONTACT.phoneHref}
          className={`block text-sm ${muted} ${hover} transition-colors`}
        >
          {BUSINESS_CONTACT.phoneDisplay}
        </a>
      </div>
    </address>
  );
}
