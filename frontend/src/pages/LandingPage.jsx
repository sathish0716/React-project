import { Link } from 'react-router-dom';
import { MessageSquare, Shield, Video, Users, Zap, Globe } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from '../components/BrandLogo';

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  const features = [
    {
      icon: <MessageSquare size={22} className="text-info" />,
      title: 'Real-Time Channels & DMs',
      desc: 'Instant Socket.IO messaging with typing indicators, reactions, file sharing, pinned messages, and search.',
    },
    {
      icon: <Video size={22} className="text-primary" />,
      title: 'HD WebRTC Voice & Video',
      desc: 'Low-latency peer-to-peer voice rooms, video calls, and screen sharing with STUN/TURN support.',
    },
    {
      icon: <Shield size={22} className="text-success" />,
      title: 'Granular RBAC & Audit Logs',
      desc: 'Backend-enforced Owner, Admin, Moderator, and custom roles with kick/ban moderation and audit trails.',
    },
    {
      icon: <Users size={22} className="text-warning" />,
      title: 'Friends & Presence',
      desc: 'Live online/idle/DND status, friend requests, group DMs, and smart unread notifications.',
    },
    {
      icon: <Globe size={22} className="text-info" />,
      title: 'Server Discovery & Invites',
      desc: 'Explore public communities or generate expiring invitation links to grow your private spaces.',
    },
    {
      icon: <Zap size={22} className="text-primary" />,
      title: 'Responsive & Customizable',
      desc: 'Obsidian dark, Midnight AMOLED, and Daylight themes crafted cleanly for desktop, tablet, and mobile.',
    },
  ];

  return (
    <div className="min-vh-100 d-flex flex-column" style={{ background: 'var(--cx-bg-deep)' }}>
      <nav className="container py-3 d-flex align-items-center justify-content-between">
        <BrandLogo size={36} />
        <div className="d-flex align-items-center gap-2">
          {isAuthenticated ? (
            <Link to="/app" className="btn cx-btn-gradient px-4">
              Open ConnectX
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline-light">
                Log In
              </Link>
              <Link to="/register" className="btn cx-btn-gradient px-4">
                Get Started
              </Link>
            </>
          )}
        </div>
      </nav>

      <header className="container py-5 text-center my-auto">
        <div
          className="d-inline-block px-3 py-1 rounded-pill mb-3 small fw-semibold"
          style={{ background: 'rgba(99, 102, 241, 0.16)', color: '#a5b4fc' }}
        >
          Real-Time Communication Platform
        </div>
        <h1 className="display-4 fw-extrabold mb-3 mx-auto" style={{ maxWidth: 760 }}>
          Where Communities, Teams &amp; Friends{' '}
          <span
            style={{
              background: 'var(--cx-gradient)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Connect Instantly
          </span>
        </h1>
        <p className="lead text-secondary mx-auto mb-4" style={{ maxWidth: 640 }}>
          Build servers with text, voice, and video channels. Chat in real time, share files,
          manage roles, and collaborate seamlessly on ConnectX.
        </p>
        <div className="d-flex justify-content-center gap-3 flex-wrap mb-5">
          <Link to={isAuthenticated ? '/app' : '/register'} className="btn cx-btn-gradient btn-lg px-4">
            {isAuthenticated ? 'Go to Dashboard' : 'Create Free Account'}
          </Link>
          <Link to="/login" className="btn btn-outline-secondary btn-lg px-4">
            Sign In
          </Link>
        </div>

        <div className="row g-4 text-start mt-2">
          {features.map((f) => (
            <div key={f.title} className="col-12 col-md-6 col-lg-4">
              <div className="cx-card cx-card-hover p-4 h-100">
                <div className="mb-3">{f.icon}</div>
                <h5 className="fw-bold mb-2">{f.title}</h5>
                <p className="text-secondary small mb-0">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </header>

      <footer className="container py-4 text-center text-secondary small border-top" style={{ borderColor: 'var(--cx-border)' }}>
        ConnectX • Built with React, Node.js, Socket.IO, MongoDB &amp; WebRTC
      </footer>
    </div>
  );
}
