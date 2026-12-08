function ContentFooter() {
  return (
    <footer className="content-footer">
      <span>
        DESIGNED & BUILT WITH INTENT <span className="footer-dot">·</span>{' '}
        {new Date().getFullYear()}
      </span>
      <span>MAZHAR HUSSAIN SHAIK</span>
      <a className="footer-privacy" href="/privacy">
        Privacy
      </a>
    </footer>
  );
}

export default ContentFooter;
