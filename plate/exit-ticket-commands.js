import {mountExitTicket} from '../exit-ticket/ticket-ui.js';

export function openExitTicket(ctx) {
  const content = document.createElement('div');
  mountExitTicket(content);
  ctx.show({id: 'exit-ticket', title: 'Exit Ticket', content, items: [], back: ctx.back});
}
