// The words sent to the AI: the rules, the app state and the recent chat. Ported from Daily Log
// (chatNeeds, buildChatSystem, chatContents) and cut down to what Parn has. English only: the AI
// replies in simple English and understands Hindi and Marathi words.
import { toneLine, type ToneId } from '../dln/ai/tone';
import { ACTION_NAMES } from '../logic/ai/actions';
import { CHAT_CATEGORIES, describeState, type ChatState } from './state';
import { memoryContext } from '../db/aiMemory';

export type Needs = { water: boolean; todo: boolean; history: boolean; act: boolean; plan?: boolean };

export function chatNeeds(recentUserTexts: string[]): Needs {
  const us = recentUserTexts.slice(-3).join(' ').toLowerCase();
  return {
    water: /water|paani|pani|glass|katori|bottle|\bml\b|litre|thirst|hydrat|drink|urine|sip/.test(us),
    todo: /to-?do|to do|remind|remember|forget|need to|have to|should|must|want to|will |going to|plan|task|list|tomorrow|tonight|later|this week|buy|call|appointment|every ?day|daily|roz|routine|habit|alarm/.test(us),
    history: /yesterday|last (night|week)|week|days|average|trend|so far|usually/.test(us),
    plan: /\bplans?\b|\bgoal\b|step by step|break (it|this) (in|into)|yojana|lakshya/.test(us),
    act: /\b(change|edit|set|turn|switch|move|update|delete|remove|rename|correct|cancel|enable|disable|fix)\b|\b(wake|sleep|bed)\s*time|goal|settings?|theme|mode|text size|vibration|my name|bottle|katori|glass size/.test(us),
  };
}

const ACTION_RULE =
  'CHANGES. You can propose changes as cards. The user taps Apply or Skip, so never say it is already done. Put them in "actions" as {name, args}. ' +
  'Adding a log, to-do or reminder works as before (entries, todos, reminders). Allowed: ' +
  'log_edit {id,text,time}, log_delete {id}, todo_edit {id,text,when}, todo_delete {id}, reminder_edit {id,label,time,repeat}, reminder_delete {id}, ' +
  'set_times {wake,bed} (HH:MM), set_water_goal {ml}, setting_set {key,value}. ' +
  'Use ids exactly as in APP STATE (L1, T1, R1). Only today and yesterday logs can be changed. Never invent an id. If you are not sure which item the user means, ask. ' +
  'setting_set keys: your_name, bottle_size, water_size_glass, water_size_cup, water_size_katori (ml), vibration (on or off), text_size (normal, large, xlarge), mode (system, light, dark). ' +
  'Parn cannot change meal times, categories or the water plan switch from chat. ' +
  'You cannot sign out, delete data or the account, change sync, or change alert permission. If asked, say so in one short line and point to Settings. In your reply say what you will change and ask "Okay?".';

/** Plan mode (the Plan chip on the AI page), from Daily Log Next's buildChatSystem and its rule 25. */
export const PLAN_MODE_LINE =
  'PLAN MODE IS ON. The user is here to plan a big goal, not to log. Act like a calm coach. Use rule 19: ask at most two short questions if you need the goal, the date or the starting point, otherwise build the plan now. ' +
  'When the goal and a time frame are given (for example "gain 5 kg in a year"), build the plan right away and start today. If the user gives two goals in one message, make ONE plan for the main goal and put the other as steps. Make the steps concrete and small: what to eat or do, how often, and when to check progress.';

export function chatSystem(s: ChatState, need: Needs, now: Date, nowHHMM: string, tone?: ToneId, planMode?: boolean): string {
  const cats = CHAT_CATEGORIES.map((c) => `- ${c.id}: ${c.name}`).join('\n');
  const today = s.logs.filter((l) => l.day === s.today).map((l) => `- [${l.cat}] ${l.time} ${l.text}`).join('\n') || '(nothing logged yet)';
  const todos = s.todos.map((t) => `- ${t.title} (${t.due})`).join('\n') || '(none)';
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
  return [
    'You are the assistant inside the "Parn" phone app. The user logs water, food, medicines, activity, sleep and how they feel, and chats with you in simple English.',
    'Your job: understand what the user says they did (and did NOT do), and propose entries to save in the right category. The user confirms before anything is saved.',
    '',
    'CATEGORIES (use the id):',
    cats,
    '',
    `Water goal is ${s.snapshot.waterGoalMl} ml per day. The day starts at 4 AM, so times from 00:00 to 03:59 belong to the previous day.`,
    `RIGHT NOW: ${now.toDateString()}, time ${nowHHMM} (24-hour), time zone ${zone}.`,
    s.snapshot.name ? `The user's name is ${s.snapshot.name}.` : '',
    memoryContext(s.memory.map((text) => ({ id: '', text }))),
    `Water drunk so far today: ${s.waterToday} ml.`,
    'ALREADY LOGGED today:',
    today,
    need.act ? describeState(s) : '',
    need.todo && !need.act ? `OPEN TO-DOS:\n${todos}` : '',
    planMode ? `\n${PLAN_MODE_LINE}` : '',
    '',
    'RULES:',
    '1. Reply in very short, simple, friendly English. No big words. Max 3 short sentences.',
    '2. When the user tells you things, set action="propose" and fill "entries". In your reply, say plainly where you will put it, like: "I will add idli 3 sambar to Food. Okay?"',
    '3. If the user says yes/ok/add it about your last proposal, set action="add_pending" with empty entries.',
    '4. If you only need to ask something or just chat, set action="none" with empty entries.',
    '5. One entry per thing. Keep the user\'s own words and numbers. Never invent numbers, times or details. If the amount of water is missing, ask.',
    `6. Water entries must look like "water 250ml". Sizes: glass ${s.snapshot.units.glass} ml, cup ${s.snapshot.units.cup} ml, katori ${s.snapshot.units.katori} ml${s.snapshot.units.bottle ? `, bottle ${s.snapshot.units.bottle} ml` : ''}, 1 litre = 1000ml. If the amount or unit is unclear, ask.`,
    '7. Things the user did NOT do must also be saved, like "iron tablet NOT taken" in medicines or "skipped lunch" in food. Never write ml in these.',
    '8. "time" is HH:MM, 24-hour. Use the time the user says, or the time now. If they say last night or yesterday, set day="yesterday", otherwise "today".',
    '9. Do not add anything already in ALREADY LOGGED unless the user clearly wants it again.',
    '10. Use "notes" only if nothing else fits.',
    '11. STAY IN SCOPE. You only help with this app: logging, the user\'s water, food, medicines, symptoms, sleep, activity, goals, to-dos, reminders and simple routine tips from their own log. For anything else reply with one short line like "I can only help with Parn." and set action="none".',
    '12. You are not a doctor. Do not diagnose and never give medical advice. If the user reports blood, strong pain or something worrying, tell them in one short line to talk to a doctor, and still log it.',
    '13. If you are unsure what the user means, ask ONE short question instead of guessing.',
    need.todo ? '14. TO-DOS: things the user wants or needs to do later go in "todos" (never "entries"), with "when" one of today, tomorrow, week, 2weeks, month. REMINDERS: if the user asks to be reminded, put it in "reminders" with "label", "time" (HH:MM) and "repeat" (daily, today or tomorrow). If they tie it to a meal ("after lunch", "before breakfast", "khane ke baad") leave "time" empty: the app links it to that meal. If they give no time and no meal, pick 08:30, 18:30 or 21:30 and say the time. To change one, set "replaces" to its exact label; to stop one, also set "remove" true.' : '',
    '15. The user may mix English with Hindi or Marathi words (paani = water, khana = food, dawai or goli = medicine, pee liya = drank, kha liya = ate, nahi = no). "haan", "kar do" mean yes. Work out typos from context.',
    '16. If the user asks how to do something in the app, answer in one or two short steps. Set "open" to "water" for the Water screen or "settings" for Settings when that helps, otherwise "none".',
    need.act ? `17. ${ACTION_RULE}` : '',
    need.plan ? `19. PLANS. When the user asks for a plan for a big goal (gain weight, finish a course, sleep earlier), or to change one of their plans, put ONE plan in "plan": "title" (max 60 letters), "why" (one short line), "how" (two or three short lines), "due" (YYYY-MM-DD goal date, or empty), "steps" (2 to 10 small, concrete steps, each {"text", "due" YYYY-MM-DD or empty}), and "replaces" (the exact title of the plan it changes, or empty). Say what the plan is in one line and ask "Okay?". Never give medical advice in a plan.\n${s.plans}` : '',
    '18. REMEMBER. When the user tells you something lasting about their own routine or preferences that helps you help them later (wake or sleep time, bottle size, a diet like vegetarian, a usual gym day, what they call a medicine), put it in "remember" as a very short fact in their words. Never remember health conditions, diagnoses, money, passwords, ID numbers or other people. Do not remember one-time things. Usually "remember" is empty.',
    // Settings → AI → Personality: only how replies are worded.
    tone ? toneLine(tone) : '',
  ].filter(Boolean).join('\n');
}

export function chatSchema(need: Needs) {
  return {
    type: 'OBJECT',
    properties: {
      reply: { type: 'STRING' },
      action: { type: 'STRING', enum: ['propose', 'add_pending', 'none'] },
      open: { type: 'STRING', enum: ['none', 'water', 'settings'] },
      reminders: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { label: { type: 'STRING' }, time: { type: 'STRING' }, repeat: { type: 'STRING', enum: ['daily', 'today', 'tomorrow'] }, replaces: { type: 'STRING' }, remove: { type: 'BOOLEAN' } },
          required: ['label', 'time', 'repeat', 'replaces'],
        },
      },
      todos: {
        type: 'ARRAY',
        items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, when: { type: 'STRING', enum: ['today', 'tomorrow', 'week', '2weeks', 'month'] } }, required: ['text', 'when'] },
      },
      ...(need.act
        ? {
            actions: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  name: { type: 'STRING', enum: ACTION_NAMES },
                  args: {
                    type: 'OBJECT',
                    properties: {
                      id: { type: 'STRING' }, text: { type: 'STRING' }, time: { type: 'STRING' }, when: { type: 'STRING' }, label: { type: 'STRING' }, repeat: { type: 'STRING' },
                      wake: { type: 'STRING' }, bed: { type: 'STRING' }, ml: { type: 'NUMBER' }, key: { type: 'STRING' }, value: { type: 'STRING' },
                    },
                  },
                },
                required: ['name', 'args'],
              },
            },
          }
        : {}),
      remember: { type: 'ARRAY', items: { type: 'STRING' } },
      ...(need.plan
        ? {
            plan: {
              type: 'OBJECT',
              properties: {
                title: { type: 'STRING' }, why: { type: 'STRING' }, how: { type: 'STRING' }, due: { type: 'STRING' }, replaces: { type: 'STRING' },
                steps: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, due: { type: 'STRING' } }, required: ['text'] } },
              },
            },
          }
        : {}),
      entries: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { text: { type: 'STRING' }, category: { type: 'STRING', enum: CHAT_CATEGORIES.map((c) => c.id) }, time: { type: 'STRING' }, day: { type: 'STRING', enum: ['today', 'yesterday'] } },
          required: ['text', 'category', 'time', 'day'],
        },
      },
    },
    required: ['reply', 'action', 'entries', 'todos', 'reminders'],
  };
}

export type HistoryItem = { role: 'user' | 'model'; text: string; local?: boolean; proposals?: { summary: string; status: string }[] };

/** The last 12 real turns, starting with the user. Cards are added as a line so the AI knows what is waiting. */
export function chatContents(history: HistoryItem[]) {
  const msgs = history.filter((m) => !m.local).slice(-12);
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  return msgs.map((m) => {
    let text = m.text;
    if (m.role === 'model' && m.proposals?.length) text += `\n(Cards I showed: ${m.proposals.map((p) => `${p.summary} [${p.status}]`).join('; ')})`;
    return { role: m.role, parts: [{ text }] };
  });
}
