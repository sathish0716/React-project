export default function Loader({ label = 'Loading ConnectX...' }) {
  return (
    <div className="d-flex flex-column align-items-center justify-content-center p-5 gap-3 w-100 h-100">
      <div className="cx-loader-ring" />
      {label && <span className="text-secondary small fw-medium">{label}</span>}
    </div>
  );
}
