## Overview
First, the script is used for automatic check [Awesome Azure Developer CLI](https://azure.github.io/awesome-azd/?tags=msft) changes of templates, and output the new and deleted templates to the `AwesomeAzd-CompareResult.json` file in the data folder.
Second, the script is used to automate the comparison of templates in [Awesome Azure Developer CLI](https://azure.github.io/awesome-azd/?tags=msft) and [Browse code samples | Microsoft Learn](https://learn.microsoft.com/en-us/samples/browse/?expanded=azure&languages=azdeveloper), and output the templates that are not published to [Browse code samples | Microsoft Learn](https://learn.microsoft.com/en-us/samples/browse/?expanded=azure&languages=azdeveloper) to the `NotPublishToLearnWebsite-Templates.txt` file in the data folder.

## Key directory structure

- data : Used to store relevant data and final results during code execution.
    - AwesomeAzd-Processing.json : Tracks repositories for issues created by the automation, issue links, and processing states. Repositories skipped because they are listed in `AwesomeAzd-PublishProcessing.json` or already have the issue are not added. `pending fix` is manually managed; `published` is set by `task-L`.
    - AwesomeAzd-PublishProcessing.json : Lists repositories to skip when creating issues, regardless of their processing state.
    - AwesomeAzd-LatestTemplates.txt : Saved the latest templates from [Awesome Azure Developer CLI](https://azure.github.io/awesome-azd/?tags=msft) . Writing them by executing the code.
    - AwesomeAzd-OldTemplates.txt : Used to save the template from the last execution of [Awesome Azure Developer CLI](https://azure.github.io/awesome-azd/?tags=msft).
    - AwesomeAzd-CompareResult.json : Saved the newly added and deleted templates from [Awesome Azure Developer CLI](https://azure.github.io/awesome-azd/?tags=msft). Writing them by executing the code.
    - LearnWebsite-LatestTemplates.txt ： Saved the latest templates from [Browse code samples | Microsoft Learn](https://learn.microsoft.com/en-us/samples/browse/?expanded=azure&languages=azdeveloper). Writing them by executing the code.
    - NotPublishToLearnWebsite-Templates.txt： Saves the templates that are not published to [Browse code samples | Microsoft Learn](https://learn.microsoft.com/en-us/samples/browse/?expanded=azure&languages=azdeveloper). Writing them by executing the code.
- src : Source code
    - Awesome-CLI.js : The script is used for automatic check [Awesome Azure Developer CLI](https://azure.github.io/awesome-azd/?tags=msft) changes of templates, and output the new and deleted templates to a json file in the data folder.
    - Learn-Website.js : Compares the Awesome AZD templates with Microsoft Learn, writes the unpublished templates to a txt file, and creates GitHub issues for unpublished repositories that are not skipped.
- .env : Save the relevant environment variables at the time of code execution


## Start
### Install the package
```
npm install

npx playwright install
```
### Run code
`npm run task-A` checks Awesome Azure Developer CLI for template changes and writes the new and deleted templates to `AwesomeAzd-CompareResult.json`. It also saves the current templates to `AwesomeAzd-LatestTemplates.txt` and removes entries in `deleteList` from `AwesomeAzd-OldTemplates.txt`. It does not create or update GitHub issues.

```
npm run task-A
```

`npm run task-L` compares the latest Awesome AZD templates with Microsoft Learn and writes all templates not found on Learn to `NotPublishToLearnWebsite-Templates.txt`. It creates issues for these unpublished repositories, including older templates that are still unpublished, not just the latest additions. Repositories listed in `data/AwesomeAzd-PublishProcessing.json` are skipped regardless of state; links are matched case-insensitively and a trailing slash is ignored. The GitHub CLI (`gh`) then checks for an issue with the same title and skips it if found. Otherwise, it creates an issue using `src/comment.md`; `<arthur>` is replaced with the repository owner's GitHub alias. The task also refreshes tracked issue states and marks repositories found on Learn as `published`. It stops without creating issues if the Learn crawl returns no samples or a sample has no valid GitHub link.
```
npm run task-L
```

Run `npm run task-AL` to run both tasks in order: first refresh Awesome AZD templates, then compare Microsoft Learn and process issues. `npm run test` runs the same sequence.

**Note: Before executing `npm run task-AL` or `npm run test`, update the latest `Microsoft Authored templates` in OneNote in `data/AwesomeAzd-OldTemplates.txt` if you need to compare against that baseline.**

### Result
View the result in the corresponding file under the data folder.