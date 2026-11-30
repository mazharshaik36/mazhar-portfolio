import { useEffect, useState } from 'react';
import { ArrowUpRight, Github, Linkedin } from 'lucide-react';

const designations = [
  'a technology lead',
  'a backend technical lead',
  'a lead backend engineer',
  'a senior software engineer',
  'a senior Node.js developer',
  'a senior backend developer',
  'a Node.js specialist',
];

function ProfilePanel() {
  const [designation, setDesignation] = useState('');

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDesignation(designations[0]);
      return;
    }

    let roleIndex = 0;
    let deleting = false;
    let currentText = '';
    let timeoutId: ReturnType<typeof setTimeout>;

    const typeEffect = () => {
      const currentRole = designations[roleIndex];

      if (!deleting) {
        currentText = currentRole.slice(0, currentText.length + 1);
        setDesignation(currentText);

        if (currentText === currentRole) {
          deleting = true;
          timeoutId = setTimeout(typeEffect, 1600);
        } else {
          timeoutId = setTimeout(typeEffect, 75);
        }
      } else {
        currentText = currentText.slice(0, -1);
        setDesignation(currentText);

        if (currentText.length === 0) {
          deleting = false;
          roleIndex = (roleIndex + 1) % designations.length;
          timeoutId = setTimeout(typeEffect, 350);
        } else {
          timeoutId = setTimeout(typeEffect, 35);
        }
      }
    };

    timeoutId = setTimeout(typeEffect, 500);

    return () => clearTimeout(timeoutId);
  }, []);

  return (
    <aside className="profile-panel">
      <div className="profile-topline">
        <span className="eyebrow">
          <span className="status-dot" /> AVAILABLE FOR OPPORTUNITIES
        </span>
        <span className="profile-index">PROFILE / 01</span>
      </div>

      <div className="hero-copy">
        <p className="hero-pretitle">LEAD BACKEND ENGINEER</p>
        <h1>
          Engineering
          <br />
          <span>systems</span> that
          <br />
          move business.
        </h1>
        <p className="hero-description">
          I'm Mazhar —{' '}
          <span className="dynamic-designation" aria-live="off">
            {designation}
          </span>
          <span className="hero-description-static">
            with <strong>9 years of experience </strong>
            building APIs, microservices and dependable digital platforms with Node.js.
          </span>
        </p>
        <a
          className="text-action resume-download"
          href="/resume.docx"
          download="Mazhar_Hussain_Shaik_Resume.docx"
        >
          Download Resume <ArrowUpRight size={16} />
        </a>
      </div>

      <div className="profile-stats">
        <div>
          <strong>
            09<span>+</span>
          </strong>
          <small>YEARS EXPERIENCE</small>
        </div>
        <div>
          <strong>03</strong>
          <small>INDUSTRY DOMAINS</small>
        </div>
        <div>
          <strong>05</strong>
          <small>CAREER ROLES</small>
        </div>
      </div>

      <div className="profile-footer">
        <span>BACKEND ENGINEERING · SYSTEM DESIGN · DELIVERY</span>
        <div className="socials">
          <a
            href="https://github.com/mazharshaik36"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
          >
            <Github size={17} />
          </a>
          <a
            href="https://www.linkedin.com/in/smazhar536"
            target="_blank"
            rel="noreferrer"
            aria-label="LinkedIn"
          >
            <Linkedin size={17} />
          </a>
        </div>
      </div>
    </aside>
  );
}

export default ProfilePanel;
