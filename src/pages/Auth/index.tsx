import React from 'react';
import SignUp from './SignUp';
import './styles.css';

import type { UserData } from '../../types/auth';

interface AuthPageProps {
  onLogin: (data: UserData) => void;
}

const AuthPage: React.FC<AuthPageProps> = ({ onLogin }) => {
  return (
    <div className="auth-container">
      <SignUp onLogin={onLogin} />
    </div>
  );
};

export default AuthPage;
