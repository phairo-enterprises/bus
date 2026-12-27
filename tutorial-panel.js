import {EngineLessons} from './tutorial-catalog.js';
import {createMovementLab} from './plate/tutorial-movement.js';
import {compareEarnedDash} from './plate/tutorial-movement-model.js';
import {mountDeliveryLesson} from './plate/tutorial-delivery.js';
import {mountTutorialMacro} from './plate/tutorial-macro.js';
import {mountContactStudy} from './plate/tutorial-contact.js';

const labs = new WeakMap();
// Trying a keyboard action closes the modal. Resume only that player's
// one pending line, without writing any progress into the saved lesson.
const practiceReturn = new WeakMap();
let active = null;
function movementLab(game) {
  if (!labs.has(game)) labs.set(game,createMovementLab(game));
  return labs.get(game);
}
function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, fn, cls) {
  const node = element('button',text,cls);
  node.type = 'button';
  node.addEventListener('click',fn);
  return node;
}
function label(text, control) {
  const node = element('label',text);
  control.setAttribute('aria-label',text);
  node.append(control);
  return node;
}
function readDraft(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return validDraft(value) ? value : null;
  } catch { return null; }
}
function validDraft(value) {
  return typeof value?.title === 'string' && value.title.trim() && value.title.length <= 80 &&
    Array.isArray(value.script) && value.script.length > 0 && value.script.length <= 32 &&
    value.script.every(line => typeof line === 'string' && line.trim() && line.length <= 640) &&
    typeof value.exercise === 'string' && value.exercise.length <= 640;
}
function close() {
  const current = active;
  if (!current) return;
  active = null;
  current.stopSpeech();
  current.lab?.close();
  current.endPractice?.();
  if (current.dialog.open) current.dialog.close();
  current.dialog.remove();
  current.onClose?.();
}
function open(id, options) {
  const lesson = EngineLessons.byId.get(id);
  if (!lesson) return false;
  if (active) close();
  const category = EngineLessons.categories.find(c => c.id === lesson.category);
  const sequence = EngineLessons.lessons;
  const position = sequence.indexOf(lesson);
  const caption = room => room.number+' · '+room.title;
  const dialog = element('dialog');
  dialog.id = 'engine-lesson-panel';
  dialog.dataset.room = id;
  dialog.style.setProperty('--lesson-ink',category.color);
  dialog.setAttribute('aria-labelledby','engine-lesson-title');
  const heading = element('h2',lesson.title);
  heading.id = 'engine-lesson-title';
  const exit = button('Back to room',close,'lesson-back');
  const top = element('header',undefined,'lesson-head');
  const location = element('div',undefined,'lesson-location');
  location.append(element('span',category.title),element('span','Room '+lesson.number+' / '+sequence.length));
  top.append(location,heading,exit);
  const main = element('div',undefined,'lesson-scroll');
  const teaching = element('section',undefined,'lesson-script');
  const teacher = element('strong');
  const step = element('span');
  const lessonSource = element('span', id === 'move-tilt' || id === 'move-wall' ? 'Interactive design study' : lesson.station === 'movement' ? 'Movement lab' :
    lesson.status === 'lesson' ? 'Design lesson' : lesson.status === 'lab' ? 'Practice lab' : 'Engine lesson');
  const byline = element('div',undefined,'lesson-byline');
  byline.append(teacher,step,lessonSource);
  const line = element('p',undefined,'lesson-line');
  line.setAttribute('aria-live','polite');
  let instructor = options.bot || 'B0001', index = 0, speaking = null;
  const key = 'max.engine.lesson-script.v1.'+id;
  let draft = readDraft(key);
  let script = lesson;
  function stopSpeech() {
    if (speaking) {
      speaking.onend = speaking.onerror = null;
      window.speechSynthesis?.cancel();
      speaking = null;
    }
  }
  function changeLine(n) { stopSpeech(); index=n; drawScript(); }
  const prev = button('Previous line',()=>changeLine(index-1));
  const next = button('Next line',()=>changeLine(index+1));
  const voice = button('Read aloud',()=>{
    if (speaking) { stopSpeech(); drawScript(); return; }
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(script.script[index]);
    const localVoice = synth.getVoices().find(v=>v.localService && /^en\b/i.test(v.lang));
    if (localVoice) utterance.voice = localVoice;
    utterance.onend = utterance.onerror = () => {
      if (speaking === utterance) { speaking = null; drawScript(); }
    };
    speaking = utterance;
    voice.textContent = 'Stop reading';
    synth.speak(utterance);
  });
  voice.hidden = !window.speechSynthesis || !window.SpeechSynthesisUtterance;
  const reading = element('div',undefined,'lesson-actions');
  reading.append(prev,next,voice);
  const tryIt = element('section',undefined,'lesson-exercise');
  const exerciseText = element('p');
  tryIt.append(element('h3','Try it'),exerciseText);
  const showing = element('p',undefined,'lesson-custom-title');
  teaching.append(byline,showing,line,reading);
  const labHolder = element('div');
  const lab = lesson.station === 'movement' ? movementLab(options.game) : null;
  let dashTrial;
  function drawScript() {
    teacher.textContent = 'Instructor '+instructor;
    step.textContent = (script===lesson?lesson.number+'.'+String(index+1).padStart(2,'0')+' · ':'')+'Line '+(index+1)+' of '+script.script.length;
    showing.hidden = script === lesson;
    if (!showing.hidden) showing.textContent = script.title;
    line.textContent = script.script[index];
    prev.disabled = index === 0;
    next.disabled = index === script.script.length-1;
    prev.hidden = next.hidden = script.script.length === 1;
    voice.textContent = speaking ? 'Stop reading' : 'Read aloud';
    exerciseText.textContent = script.exercise;
    if(id==='move-cast' && script===lesson && next.disabled){
      if(dashTrial===undefined)dashTrial=compareEarnedDash(options.game?.getState().map);
      if(dashTrial){
        const pairs=dashTrial.map(r=>r.dx+' / '+r.remaining);
        exerciseText.textContent+=' Measured here, travel / ticks left. Earned without a puff '+pairs[0]+
          ', with a puff '+pairs[1]+'. Direct without a puff '+pairs[2]+', with a puff '+pairs[3]+'.';
      }else exerciseText.textContent+=' The practice launches did not match. Return to room 025 and try again.';
    }
    tryIt.hidden = !script.exercise;
    if(lesson.keyboardSteps){
      tryIt.replaceChildren(tryIt.firstElementChild,exerciseText);
      const step=script===lesson&&lesson.keyboardSteps[index];
      if(!step)return;
      const [caption,action,refs]=step;
      const row=element('div',undefined,'lesson-actions');
      row.append(button(caption,()=>{
        // Closing relinquishes modal input before requesting the very same game keyboard.
        practiceReturn.set(options.game,{id,index});
        close();
        const board=window.MAXCommandBoard?.current(document);
        if(action==='Pointer')window.dispatchEvent(new Event('max:toggle-pointer'));
        else if(action==='Remap')board?.openRemap('apps');
        else if(action==='Full')board?.openFull();
        else if(action==='Search')board?.openSearch();
        else board?.openApps();
      }));
      const base='https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/';
      for(const [file,first,last] of refs){
        const link=element('a','#322 · '+file+' L'+first+'–'+last);
        link.href=base+file+'#L'+first+'-L'+last;
        link.target='_blank';link.rel='noopener noreferrer';
        link.style.color='var(--lesson-ink)';
        row.append(link);
      }
      tryIt.insertBefore(row,exerciseText);
    }
  }
  const guide = element('details');
  guide.append(element('summary','Change instructor'));
  const botCount = options.population?.counts().bots;
  const picked = element('input');
  picked.type='number'; picked.inputMode='numeric'; picked.min='1';
  picked.max=String(botCount || 1); picked.step='1';
  picked.value=String(Number(instructor.replace(/^B/,'')) || 1);
  const guideStatus = element('p',undefined,'lesson-status');
  guideStatus.role='status';
  const changeBot = button('Use bot',()=>{
    const n=picked.valueAsNumber;
    if (!Number.isInteger(n) || n<1 || n>botCount) {
      guideStatus.textContent='Choose a registered bot from 1 to '+botCount+'.'; return;
    }
    const name = options.population.briefing(n-1).bot;
    stopSpeech(); instructor=name; options.onBotChange?.(name); drawScript();
    guideStatus.textContent=name+' is teaching this script.';
  });
  const selector = element('div',undefined,'lesson-field-row');
  selector.append(label('Instructor number',picked),changeBot);
  guide.append(selector,guideStatus); guide.hidden=!botCount;

  const author = element('details');
  author.append(element('summary','Write a teaching script'));
  const title=element('input'); title.maxLength=80; title.value=draft?.title || '';
  const words=element('textarea'); words.rows=4; words.maxLength=8192; words.value=draft?.script.join('\n') || '';
  const task=element('textarea'); task.rows=2; task.maxLength=640; task.value=draft?.exercise || '';
  const note=element('p',undefined,'lesson-status'); note.role='status';
  const builtin=button('Teach engine lesson',()=>teach(lesson));
  const saved=button('Teach saved script',()=>{ if(draft) teach(draft); });
  const store=button('Save and teach',()=>{
    const value = {title:title.value.trim(),script:words.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),exercise:task.value.trim()};
    if (!validDraft(value)) { note.textContent='Enter a title and 1–32 teaching lines of up to 640 characters each.'; return; }
    try { localStorage.setItem(key,JSON.stringify(value)); }
    catch { note.textContent='The browser could not save this script.'; return; }
    draft=value; teach(draft); note.textContent='Saved in this room on this device.';
  });
  function teach(value) {
    stopSpeech(); script=value; index=0; saved.hidden=!draft;
    builtin.disabled=script===lesson; drawScript();
  }
  const authorButtons=element('div',undefined,'lesson-actions');
  authorButtons.append(store,saved,builtin);
  author.append(label('Script title',title),label('Teaching lines (one per line)',words),
    label('Practice exercise (optional)',task),authorButtons,note);

  function travel(target) {
    close(); options.travel(target);
  }
  const links=element('nav',undefined,'lesson-links');
  links.setAttribute('aria-label','Connected rooms');
  links.append(element('h3','Connected rooms'));
  for (const target of lesson.related) {
    const other = EngineLessons.byId.get(target);
    if (other) links.append(button(caption(other),()=>travel(other.id)));
  }
  const route=element('details');
  route.append(element('summary','All lesson rooms'));
  const select=element('select');
  for(const wing of EngineLessons.categories){
    const group=element('optgroup'); group.label=wing.title;
    for(const room of EngineLessons.lessons.filter(l=>l.category===wing.id)) {
      group.append(new Option(caption(room),room.id));
    }
    select.append(group);
  }
  select.value=id;
  const routeRow=element('div',undefined,'lesson-field-row');
  routeRow.append(label('Lesson room',select),button('Enter room',()=>travel(select.value)));
  route.append(routeRow);
  const along=element('nav',undefined,'lesson-along');
  along.setAttribute('aria-label','Lesson sequence');
  const before=sequence[position-1],after=sequence[position+1];
  if(before) along.append(button('← '+caption(before),()=>travel(before.id)));
  if(after) along.append(button(caption(after)+' →',()=>travel(after.id)));
  main.append(teaching,labHolder,tryIt,links,along,route,guide,author);
  dialog.append(top,main);
  (document.fullscreenElement || document.body).append(dialog);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  // The game has window-level controls. Keep dialog typing, arrows and Space
  // in their native controls, including when the teaching script is being edited.
  for(const type of ['keydown','keyup']) dialog.addEventListener(type,event=>event.stopPropagation());
  active={dialog,lab,stopSpeech,onClose:options.onClose};
  const resume=practiceReturn.get(options.game);
  practiceReturn.delete(options.game);
  teach(lesson);
  if(resume?.id===id && lesson.keyboardSteps?.[resume.index])changeLine(resume.index);
  dialog.showModal();
  if(lab) lab.mount(labHolder,lesson.property);
  if(id==='move-macros') active.endPractice=mountTutorialMacro(labHolder,options.game);
  if(id==='net-textme' && options.openGauge){
    tryIt.append(button('Visit the courtyard Axiom Gauge',()=>{close();options.openGauge();}));
  }
  if(id==='move-tilt' || id==='move-wall') active.endPractice=mountContactStudy(labHolder,id);
  if(id==='field-footprint' || id==='field-delivery') mountDeliveryLesson(labHolder);
  if(options.openEditor && (lesson.category==='editor' || id==='field-footprint' || id==='field-delivery')){
    labHolder.append(button('Open courtyard plate editor',()=>{close();options.openEditor();}));
  }
  return true;
}

export const EngineLessonPanel = {open,close,movementLab,get lab(){return active?.lab;}};
