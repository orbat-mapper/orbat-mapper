# Share scenarios

There are two ways to share a scenario with others:

- **Share scenario online** uploads an encrypted copy and gives you a link to it. This is the best choice for most scenarios,
  especially large ones.
- **Share scenario as URL** puts the whole scenario in the link itself. Nothing is uploaded, but it only works for smaller
  scenarios.

## Share a scenario online

### How to share

1. Open the scenario you want to share.
2. Open the main menu and select **File** > **Share scenario online...**.
3. Click **Upload and generate link**.
4. When the upload is complete, click **Copy Link**.

You can now paste the link into an email, chat or document. It works for **90 days**.

::: warning
Anyone with the full link can open the scenario and get all the data in it. Only share it with people who should see the
scenario, and add a password if the data is sensitive.
:::

### Add a password

With a password, the recipient needs both the link **and** the password to open the scenario. Send the password in a
different way than the link, for example by phone.

1. Turn on **Also require a password**.
2. Enter a strong **Password**.
3. Add a **Description** if you want to.
   ::: warning
   The description is **not** protected by the password. Anyone with the link can read it, so don't put sensitive
   information there.
   :::
4. Click **Upload and generate link**.

### How your data is protected

ORBAT Mapper always encrypts the scenario in your browser before uploading it. The encryption key is the part of the link
after the `#` character, which browsers don't send to servers. The server therefore only stores encrypted data that it can't
read, and never receives the key, your password or the unencrypted scenario.

- **Link encryption**: AES-GCM with a random 256-bit key for each share. The key is only in the link.
- **Password encryption**: AES-GCM (256-bit key), with the key derived using PBKDF2 (SHA-256).
- **Data integrity**: the encryption includes a check that detects changes to the data.

::: tip
The **Recently shared** list in the **File** menu stores the full links, including their keys. Anyone who can use your
browser can open these scenarios.
:::

### Limits

- **Uploads**: there is an hourly upload limit to prevent abuse. If you reach it, wait a while and try again.
- **Size**: very large scenarios may exceed the maximum upload size. If so, download the scenario as a file and send that
  instead.
- **Old links**: links from earlier versions of ORBAT Mapper don't contain a key. They still work until they expire.

## Share a scenario as a URL

This method compresses the whole scenario and puts it in the link, so you can share it without using a server.

### How to share

1. Open the scenario you want to share.
2. Open the main menu and select **File** > **Share scenario as URL...**.
3. Click **Copy Link**.

You can now paste the link into an email, chat or document.

::: warning
Anyone with the link gets all the scenario data.
:::

### URL length limits

The larger the scenario, the longer the link. Some browsers and chat applications cut off long URLs, often somewhere between
2,000 and 8,000 characters, so always test the link before you rely on it. If the link is too long, share the scenario online
or send it as a file.

## Open a shared scenario

When you open a shared link, ORBAT Mapper shows an import screen. For a scenario shared online, click **Download Scenario**
first. The screen then shows the name and description of the scenario, and how many units and sides it
has. If the scenario is protected by a password, you only see the description (if there is one) until you enter the password.

You then have these options, depending on whether you already have a scenario with the same ID in your browser:

- **Load Scenario**: load the scenario. Shown if you don't already have it.
- **Overwrite**: replace your version with the shared one.
- **Create Copy**: keep your version and add the shared one as a copy, with a new ID and "(copy)" added to its name.
