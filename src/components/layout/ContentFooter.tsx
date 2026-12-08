function ContentFooter() {
  return (
    <footer className="content-footer">
      <span className="footer-meta">
        <span>
          DESIGNED & BUILT WITH INTENT <span className="footer-dot">·</span>{' '}
          {new Date().getFullYear()}
        </span>
        <span className="footer-privacy-group">
          <span className="footer-dot" aria-hidden="true">
            ·
          </span>
          <a className="footer-privacy" href="/privacy">
            Privacy
          </a>
        </span>
      </span>
      <span className="footer-name">MAZHAR HUSSAIN SHAIK</span>
    </footer>
  );
}

export default ContentFooter;
