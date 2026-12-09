import { ArrowUpRight, Download, Github, Linkedin } from 'lucide-react';

function ProfilePanel() {
  return (
    <aside className="profile-panel">
      <div className="profile-topline">
        <span className="eyebrow">
          <span className="status-dot" aria-hidden="true" />
          AVAILABLE TO JOIN IMMEDIATELY
        </span>

        <span className="profile-index">PROFILE / 01</span>
      </div>

      <div className="hero-copy">
        <p className="hero-pretitle">SENIOR / LEAD BACKEND ENGINEER</p>

        <h1>
          Engineering
          <br />
          <span>systems</span> that
          <br />
          move business.
        </h1>

        <p className="hero-description">
          <span className="hero-introduction">
            I'm Mazhar —{' '}
            <span className="static-designation">a backend engineer and technical lead</span>
          </span>

          <span className="hero-description-static">
            with approximately <strong>9 years of professional experience</strong>, specializing in
            backend engineering, distributed systems, scalable APIs and technical leadership across
            banking, eCommerce and enterprise environments.
          </span>
        </p>

        <a
          className="text-action resume-download"
          href="/resume.docx"
          data-analytics="resume_download_click"
          download="Mazhar_Hussain_Shaik_Resume.docx"
          aria-label="Download resume in Word format"
          title="Download resume (.docx)"
        >
          <Download size={15} aria-hidden="true" />
          <span>Download Resume</span>
          <span className="resume-format" aria-hidden="true">
            DOCX
          </span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>

      <div className="profile-stats">
        <div>
          <strong>09</strong>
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
            data-analytics="github_clicked"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub profile (opens in a new tab)"
            title="GitHub profile"
          >
            <Github size={17} aria-hidden="true" />
          </a>

          <a
            href="https://www.linkedin.com/in/smazhar536"
            data-analytics="linkedin_clicked"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="LinkedIn profile (opens in a new tab)"
            title="LinkedIn profile"
          >
            <Linkedin size={17} aria-hidden="true" />
          </a>
        </div>
      </div>
    </aside>
  );
}

export default ProfilePanel;
