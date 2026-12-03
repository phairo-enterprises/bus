import test from 'node:test';
import assert from 'node:assert/strict';
import {openGameMuseum} from '../plate/game-museum.js';
import {gameFunctions, gamesForFunction, museumGames, retrospective} from '../axiom-gauge/game-lexicon.js';

function menu() {
  let current, destination;
  const ui = {
    openDialog(id,title,items) { current={id,title,items}; },
    tex:(tag,text)=>({tag,text}), button:(text,run)=>({text,run}),
    link:(text,href)=>({text,href}), list:(...items)=>items,
    visit:id=>{ destination=id; }, back:()=>{}
  };
  openGameMuseum(ui);
  return {
    get page(){return current;}, get destination(){return destination;},
    click(text){const control=current.items.find(item=>item.text===text); assert.ok(control,text);control.run();}
  };
}

test('the historical ranking links to the correct edition, rationale and playable exhibit',()=>{
  const ui=menu();
  ui.click('Compare historical rankings');
  assert.deepEqual(ui.page.items.filter(item=>item.text.startsWith('#')).map(item=>item.text),
    ['#3 of 50 · Dark Souls','#7 of 50 · Halo: Combat Evolved']);
  assert.equal(ui.page.items.find(item=>item.href)?.href,retrospective.url);
  ui.click('#3 of 50 · Dark Souls');
  ui.click('Why these sources?');
  assert.equal(ui.page.items.filter(item=>item.href).length,2);
  ui.click('Back to Dark Souls');
  ui.click('Visit the Parish shortcut');
  assert.equal(ui.destination,'museum-dark-souls');
});

test('function lookup distinguishes placement from search, routes from titles, and outdoor cuts from the campaign',()=>{
  assert.equal(new Set(gameFunctions.map(term=>term.id)).size,gameFunctions.length);
  const term=id=>gameFunctions.find(term=>term.id===id);
  assert.notDeepEqual(term('place-ball').actions,term('find-place-ball').actions);
  assert.deepEqual(gamesForFunction('approach-choice').map(game=>game.id),['halo']);
  for(const game of museumGames)for(const id of game.terms)assert.ok(term(id));
  const ui=menu();
  ui.click('Browse by player action');
  ui.click('Traverse linked places');
  ui.click('Hollow Soul · Crosswell and Tinwater');
  for(const [id,title] of museumGames.find(game=>game.id==='hollow-soul').visits){
    ui.click(title);
    assert.equal(ui.destination,id);
  }
  assert.equal(retrospective.positions['hollow-soul'],undefined);
});
