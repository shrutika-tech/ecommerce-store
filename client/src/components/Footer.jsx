import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <span>KILO Electronics &middot; Portfolio project (Razorpay test mode in Stage 3)</span>
        <span>
          <Link to="/">Catalog</Link> &middot; Studio product images documented in{' '}
          <span className="mono">PHOTO_SOURCES.md</span>
        </span>
      </div>
    </footer>
  );
}
