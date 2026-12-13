import { expect, test, beforeEach } from 'vitest'
import fs from 'fs'
import path from 'path'

// Load your actual HTML file before each test runs
beforeEach(() => {
    const html = fs.readFileSync(path.resolve(__dirname, './index.html'), 'utf8')
    document.documentElement.innerHTML = html
})

test('HTML has core elements loaded', () => {
    const heading = document.querySelector('h1')
    expect(heading).not.toBeNull()
})
