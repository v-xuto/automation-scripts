
const {Run,COLOR} = require('../utils/base')
const auto = require('../utils/automation')
const file = require('../utils/file')
const processing = require('../utils/processing')
const singleLog = require('single-line-log').stdout;
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

require('dotenv').config();

const Awesome_CLI_FilePath = process.env.Awesome_CLI_newFilePath
const Learn_Website_FilePath = process.env.Learn_Website_FilePath
const resultFilePath = process.env.Learn_Website_result
const processingFilePath = process.env.Awesome_CLI_processing
const publishProcessingFilePath = path.join(__dirname, '../data/AwesomeAzd-PublishProcessing.json')
const url = process.env.Learn_Website_URL
async function main(page) {

    await page.goto(url)

    let querySelector = ".card-content-title"
    let attribute = "href"
    let paging = ".pagination-next"
    let firstList = await auto.getWebListByPaging(page, querySelector, attribute, paging)

    console.log("First crawl data: ", firstList.length);
    if (firstList.length === 0) {
        throw new Error('No samples were found on Microsoft Learn; issue processing was not run')
    }

    let strList = await getRealUrl(page, firstList)

    // strList = await trimStrList(strList)

    console.log("Second crawl data: ", strList.length);
    if (strList.length !== firstList.length) {
        throw new Error(`Incomplete Microsoft Learn crawl: expected ${firstList.length} repository links, found ${strList.length}`)
    }

    await file.writeTxt(Learn_Website_FilePath, strList,"Save the Learn_Website data")

    const Learn_Website_strList = await trimStrList(strList)

    await file.formatFile(Awesome_CLI_FilePath,"Filter the Awesome_CLI data")


    let res = await file.compare(Learn_Website_strList,Awesome_CLI_FilePath)
    

    await file.writeTxt(resultFilePath, res.addList)
    processing.markPublished(processingFilePath, Learn_Website_strList)
    const createdRepositories = await createIssuesForUnpublishedRepositories(res.addList)
    await updateProcessingFromIssues(createdRepositories)

}

Run(false, main)

const updateProcessingFromIssues = async (createdRepositories) => {
    const updates = []
    const records = processing.readProcessing(processingFilePath)
    const created = new Set(createdRepositories.map(processing.normalizeRepo))

    for (const record of records) {
        const repository = record.repoLink
        if (created.has(processing.normalizeRepo(repository))) continue
        if (!['no reply', 'replyed', 'closed as not planned', 'closed as completed'].includes(record.state)) continue
        const match = repository.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/i)
        if (!match) continue

        const [, owner, name] = match
        const repo = `${owner}/${name}`
        const { stdout } = await execFileAsync('gh', [
            'issue', 'list',
            '--repo', repo,
            '--state', 'all',
            '--search', 'in:title "[Optional] Publish to azure samples browser"',
            '--limit', '100',
            '--json', 'number,state,comments,stateReason,title,url'
        ])
        const issues = JSON.parse(stdout)
        const issue = issues.find(item => item.title === '[Optional] Publish to azure samples browser')
        if (!issue) continue

        const hasComments = Array.isArray(issue.comments) ? issue.comments.length > 0 : issue.comments > 0
        let state = issue.state === 'OPEN'
            ? (hasComments ? 'replyed' : 'no reply')
            : issue.stateReason === 'COMPLETED'
                ? 'closed as completed'
                : 'closed as not planned'
        updates.push({ repoLink: repository, IssueLink: issue.url, state })
    }

    processing.updateAutomaticStates(processingFilePath, updates)
}

const createIssuesForUnpublishedRepositories = async (repositories) => {
    const createdRepositories = []
    const commentPath = path.join(__dirname, 'comment.md')
    const commentTemplate = fs.readFileSync(commentPath, 'utf8')
    const titleMatch = commentTemplate.match(/^## title\s*\r?\n\s*\r?\n([^\r\n]+)/m)
    const contentMatch = commentTemplate.match(/^## content\s*\r?\n\s*\r?\n([\s\S]*?)(?=^## |$)/m)
    const title = titleMatch ? titleMatch[1].trim() : ''
    const content = contentMatch ? contentMatch[1].trim() : ''

    if (!title || !content) {
        throw new Error(`Invalid issue template: ${commentPath}`)
    }

    if (!fs.existsSync(publishProcessingFilePath)) {
        throw new Error(`Publish processing file not found: ${publishProcessingFilePath}`)
    }
    const publishRepositories = new Set(processing.readProcessing(publishProcessingFilePath)
        .map(record => processing.normalizeRepo(record.repoLink)))

    for (const repository of repositories) {
        const match = repository.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/i)
        if (!match) {
            console.warn(`Skip invalid GitHub repository URL: ${repository}`)
            continue
        }

        const [, owner, name] = match
        const repo = `${owner}/${name}`
        if (publishRepositories.has(processing.normalizeRepo(repository))) {
            console.log(COLOR.yellow, `Skip issue because repository is listed in publish processing: ${repo}`)
            continue
        }

        const { stdout } = await execFileAsync('gh', [
            'issue', 'list',
            '--repo', repo,
            '--state', 'all',
            '--search', `in:title "${title}"`,
            '--limit', '100',
            '--json', 'title'
        ])
        const issues = JSON.parse(stdout)
        if (issues.some(issue => issue.title === title)) {
            console.log(COLOR.yellow, `Skip issue with existing title in ${repo}: ${title}`)
            continue
        }

        const body = content.replace(/<arthur>/g, owner)
        console.log(COLOR.cyan, `Creating issue in ${repo}`)
        const { stdout: createOutput } = await execFileAsync('gh', [
            'issue', 'create',
            '--repo', repo,
            '--title', title,
            '--body', body
        ])
        const issueUrl = createOutput.match(/https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+/)?.[0]
        if (!issueUrl) {
            throw new Error(`Issue was created in ${repo}, but its URL could not be read from gh output`)
        }

        processing.addRepositories(processingFilePath, [repository])
        processing.updateAutomaticStates(processingFilePath, [
            { repoLink: repository, IssueLink: issueUrl, state: 'no reply' }
        ])
        createdRepositories.push(repository)
    }

    return createdRepositories
}

const getRealUrl = async (page, firstList) => {

    let strList = []
    console.log("");

    for (let index = 1; index <= firstList.length; index++) {
        singleLog(`${index}/${firstList.length}    Loading...`)
        const item = firstList[index - 1];
        let url = "https://learn.microsoft.com" + item

        for (let j = 0; j < 20; j++) {
            try {
                await page.goto(url, { timeout: 10000 });
                break;
            } catch (error) {
                if (j>10) {
                    console.log(COLOR.red, `
                        
                        Error:
                        ------Description Failed to obtain the github address using ${url}
                        ------Number of retries : ${j}
                        ------specific reason : ${error.message}}

                        `);
                }
                if (j === 19) throw error
            }
        }

        let element = await page.locator('[data-bi-name="browse-to-github"]')
        let str = await element.getAttribute("href")
        if (!str || !/^https?:\/\/github\.com\/[^/]+\/[^/]+(?:\/|$)/i.test(str)) {
            throw new Error(`Invalid GitHub repository link for Microsoft Learn sample: ${url}`)
        }
        strList.push(str)
    }

    console.log("");
    console.log(`${firstList.length}/${firstList.length}    Loading completed`)

    return strList
}


// const trimStrList = async (strList) => {
//     let newList = []
//     strList.forEach(str => {
//         str = str.trim()
//         if (str.endsWith("docs")) {
//             str = str.slice(0, -("docs".length))
//         }
//         if (str.endsWith("/tree/main/")) {
//             str = str.slice(0, -("/tree/main/".length))
//         }

//         if (str.endsWith("/")) {
//             console.log(str);
//             str = str.slice(0, -("/".length))
//         }
        
//         newList.push(str)
//     })
//     return newList
// }

const trimStrList = async (strList) => {
    let newList = []
    strList.forEach(str => {
        str = str.trim()
        str = (str.split("/tree"))[0]

        if (str.endsWith("/")) {
            console.log(str);
            str = str.slice(0, -("/".length))
        }
        
        newList.push(str)
    })
    return newList
}