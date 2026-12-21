const { Run } = require('../utils/base')
const auto = require('../utils/automation')
const file = require('../utils/file')

require('dotenv').config();

const oldFilePath = process.env.Awesome_CLI_oldFilePath
const newFilePath = process.env.Awesome_CLI_newFilePath
const resultFilePath = process.env.Awesome_CLI_result
const url = process.env.Awesome_CLI_URL

async function main(page) {

    // if (fs.existsSync(newFilePath)) {
    //     await file.refreshTxt(oldFilePath, newFilePath)
    // }

    await page.goto(url)

    // Wait for page to load completely
    await page.waitForLoadState('networkidle')
    
    let querySelector = "code"
    let attribute = ""
    
    // Add pagination functionality - for awesome-azd website pagination buttons
    // This selector may need to be adjusted based on the actual website pagination button structure
    let pagingSelector = "button[aria-label*='Next'], button:has-text('Next'), [data-testid='pagination-next'], .ms-Button--primary:has-text('Next')"
    
    console.log(`Starting to access website: ${url}`)
    
    let strList = await auto.getWebListByPaging(page, querySelector, attribute, pagingSelector)

    const pageText = await page.locator('body').innerText()
    const templateCountMatch = pageText.match(/\b\d+\s*[-–]\s*\d+\s+of\s+(\d+)\s+templates\b/i)
    if (!templateCountMatch) {
        throw new Error('Unable to determine the total template count from the catalog page')
    }

    const expectedTemplateCount = Number(templateCountMatch[1])
    if (strList.length !== expectedTemplateCount) {
        throw new Error(`Incomplete template crawl: expected ${expectedTemplateCount}, found ${strList.length}`)
    }

    let rows = await trimStrList(strList)
    if (rows.length !== expectedTemplateCount) {
        throw new Error(`Invalid template commands: expected ${expectedTemplateCount}, found ${rows.length}`)
    }

    await file.writeTxt(newFilePath, rows, "Save the new data")

    await file.formatFile(oldFilePath, "Filter the old data")

    let res = await file.compare(oldFilePath, newFilePath)

    await file.writeJson(resultFilePath, res)
    await file.removeTxtItems(oldFilePath, res.deleteList, "Remove deleted templates from old data")

}

Run(false, main)




const trimStrList = async (strList) => {
    let newList = []
    strList.forEach(str => {
        const match = str.trim().match(/^azd init -t\s+(\S+)\s*$/i)
        if (!match) return

        const template = match[1]
        const repository = template.includes('/')
            ? template
            : `Azure-Samples/${template}`
        newList.push(`https://github.com/${repository}`)
    })
    return newList
}

