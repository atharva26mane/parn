# DLN logic

Pure logic copied from Daily Log Next (`daily-log-react/src/lib`), kept close to the original so later fixes can be copied file by file. Do not import screens, storage APIs or the network from here.

Parn data reaches this code through `fromParn.ts` (records to the DLN day/entry shape) and `src/db/diary.ts` (loads those records from the local database). See docs/decisions.md, "Logic port from Daily Log Next".
