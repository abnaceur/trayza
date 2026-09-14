import {spawn} from 'node:child_process'
process.loadEnvFile('apps/backend/packages/api/.env')
const child=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test','--config=playwright.staff.config.ts'],{stdio:'inherit',env:process.env})
child.on('exit',code=>process.exitCode=code??1)
