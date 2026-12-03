// Old player bookmarks use the same shell as the cabinet and the public title.
if (['https:', 'http:', 'file:'].includes(location.protocol)) {
  const destination = new URL(location.href);
  destination.pathname = location.protocol === 'file:' ? new URL('../index.html', destination).pathname : '/';
  if (destination.searchParams.get('preview') !== 'local' &&
      destination.searchParams.get('open') !== 'hollow-soul') {
    destination.searchParams.set('play', 'online');
  }
  location.replace(destination.href);
}
