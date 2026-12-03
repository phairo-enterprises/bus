import {gameFunctions, gamesForFunction, museumGames, retrospective} from '../axiom-gauge/game-lexicon.js';

// Use the same dialog, focus and bindings as every other World destination.
export function openGameMuseum({openDialog, tex, button, link, list, visit, back}) {
  const paragraph = value => tex('p', value);
  function page(id, title, items) {
    openDialog('museum-'+id, title, list(...items));
  }
  function source(title, url) {
    const anchor = link(title, url);
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }
  function exhibit(game, previous) {
    const position = retrospective.positions[game.id];
    page(game.id, game.title, [
      paragraph(game.edition+' · '+game.excerpt),
      paragraph(game.adaptation),
      paragraph('Original museum placement · '+game.neighbor),
      ...game.visits.map(([id, title])=>button(title, ()=>visit(id))),
      ...game.terms.map(id=>{
        const term = gameFunctions.find(term=>term.id===id);
        return button(term.name, ()=>category(term));
      }),
      button('Why these sources?', ()=>page(game.id+'-sources', game.excerpt, [
        ...game.sources.flatMap(item=>[paragraph(item.basis), source(item.title, item.url)]),
        button('Back to '+game.title, ()=>exhibit(game, previous))
      ])),
      ...(position ? [button('The Guardian · #'+position+' of '+retrospective.size, ranking)] : []),
      button('Back', previous)
    ]);
  }
  function category(term) {
    const games = gamesForFunction(term.id);
    page(term.id, term.name, [
      paragraph(term.actions.join(' → ')),
      paragraph(term.complete),
      ...games.map(game=>button(game.title+' · '+game.excerpt, ()=>exhibit(game, ()=>category(term)))),
      ...(!games.length ? [paragraph('No playable excerpt has been catalogued for this action yet.')] : []),
      button('All functional categories', lexicon)
    ]);
  }
  function lexicon() {
    page('lexicon', 'Functional game lexicon', [
      ...gameFunctions.map(term=>button(term.name, ()=>category(term))),
      button('Back to game museum', home)
    ]);
  }
  function ranking() {
    const games = museumGames.filter(game=>Object.hasOwn(retrospective.positions, game.id))
      .sort((a,b)=>retrospective.positions[a.id]-retrospective.positions[b.id]);
    page('ranking', 'Historical game rankings', [
      paragraph(retrospective.title+' · '+retrospective.date),
      paragraph(retrospective.basis),
      ...games.map(game=>button('#'+retrospective.positions[game.id]+' of '+retrospective.size+' · '+game.title, ()=>exhibit(game, ranking))),
      source('Read the original ranking', retrospective.url),
      button('Back to game museum', home)
    ]);
  }
  function home() {
    page('home', 'Axiom Gauge · Game museum', [
      button('Browse by player action', lexicon), button('Compare historical rankings', ranking),
      ...museumGames.map(game=>button(game.title+' · '+game.excerpt, ()=>exhibit(game, home))),
      button('Back to World destinations', back)
    ]);
  }
  home();
}
