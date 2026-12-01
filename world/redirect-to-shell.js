// Old player bookmarks use the same shell as the cabinet and the public title.
// A previously downloaded, self-contained scene can still run from disk.
if (location.protocol === 'https:' || location.protocol === 'http:') {
  const destination = new URL(location.href);
  destination.pathname = '/';
  if (destination.searchParams.get('preview') !== 'local' &&
      destination.searchParams.get('open') !== 'hollow-soul') {
    destination.searchParams.set('play', 'online');
  }
  location.replace(destination.href);
}
