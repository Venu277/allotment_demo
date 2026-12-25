import React from 'react';
import { useNavigate } from 'react-router-dom';
import { IntroSplash } from '../components/IntroSplash';

export const IntroPage: React.FC = () => {
  const navigate = useNavigate();

  const handleEnter = () => {
    try {
      window.sessionStorage.setItem('dy_intro_seen', '1');
    } catch {
      // sessionStorage unavailable
    }
    navigate('/');
  };

  return <IntroSplash visible onComplete={handleEnter} autoCloseMs={0} ctaLabel="Enter DineYatra" />;
};
