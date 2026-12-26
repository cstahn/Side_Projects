/**
 * CRASH MODE as one of the modes ('pileup' is its old name and stays the id). Everything lives in ./crash:
 *   run.ts     the whole flow: open city, arrive, guide, launch, crash, bill, again        camera.ts  the director
 *   feed.ts    pods that keep coming             bill.ts    dollars and the receipt        marks.ts   columns, arrows, pickups
 *   list.ts    all 14 sites                      prices.ts  tuning                         officer.ts the safety officer
 *   event.ts   ids for startRun                  bot.ts     test drivers                   dev.ts     crash-dev.html
 */
export { CrashMode as PileUp } from './crash/run';
