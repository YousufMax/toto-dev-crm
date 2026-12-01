import React from 'react';
import { useAuth } from '../context/AuthContext';
import { SpaceLogin } from '../components/ui/space-login';

export const LoginView: React.FC = () => {
  const { login } = useAuth();

  return (
    <SpaceLogin
      title="TOTO Dev CRM"
      subtitle="Sign in to access your mission control"
      showSocialButtons={false}
      onSubmit={async ({ email, password }) => {
        await login(email, password);
      }}
    />
  );
};
