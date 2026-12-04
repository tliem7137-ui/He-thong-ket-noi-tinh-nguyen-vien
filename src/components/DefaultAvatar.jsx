import { Building2, User } from 'lucide-react';

export const DefaultAvatar = ({ organization = false, className }) => {
  const Icon = organization ? Building2 : User;

  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full ${className}`}>
      <Icon className="size-1/2" />
    </span>
  );
};
