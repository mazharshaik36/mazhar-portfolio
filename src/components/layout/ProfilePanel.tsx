import { ArrowUpRight, Github, Linkedin } from 'lucide-react';

function ProfilePanel() {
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
          I'm Mazhar — a backend engineer with <strong>9 years of experience </strong>
          building APIs, microservices and dependable digital platforms with Node.js.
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
