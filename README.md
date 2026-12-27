# My website

Site is live here: https://www.simonolander.org

#### Install

```shell script
npm run install
```

#### Run locally

```shell script
npm run dev
```

#### Release

Deploying to `master` deploys a new version of the site.

#### Ionicons

For browsing: https://ionic.io/ionicons/v4

## Hosting

The site is hosted on AWS, in an S3 bucket. The following resources need to be created in AWS:

* An S3 bucket for hosting
* An IAM user for CICD
* A certificate for TLS
* A CloudFront distribution

The IAM user's credentials must be added to Github Secrets.