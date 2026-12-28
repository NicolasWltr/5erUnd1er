export default function LogPanel({ logs }) {
  return (
    <aside className="panel log-panel">
      <h3>Verlauf</h3>
      <ul>
        {logs.map((text, i) => <li key={i}>{text}</li>)}
      </ul>
    </aside>
  );
}
