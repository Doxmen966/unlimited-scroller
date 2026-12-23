const show = (id, text) => {
  document.getElementById(id).textContent = text;
};

try {
  const response = await fetch('/api/status');
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const status = await response.json();
  show('version', status.version);
  show('created', new Date(status.dataCreatedAt).toLocaleString('de-DE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }));
  show('state', 'Die App läuft.');
} catch (error) {
  console.error(error);
  show('state', 'Der Server antwortet nicht richtig. Details stehen im Container-Log.');
}
