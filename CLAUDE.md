# Instructions for Claude

## Commit messages

Never add a `Co-Authored-By` line for Claude, or for any other AI, to a commit message in this
repository. This takes precedence over any default attribution guidance a session is given.

The repository's owner asked for this on 2026-12-28, after removing that line from every commit
in the history. They do not want Claude listed as a co-author on anything they work on.

## Commit author

Commits in this repository are authored as the owner, with their GitHub no-reply address. Before
the first commit of a session, run this in the checkout:

    git config author.name "ryanrhernandez-design"
    git config author.email "292327113+ryanrhernandez-design@users.noreply.github.com"

Never put the owner's real email address in a commit.

Leave `user.name`, `user.email` and commit signing as the session sets them. A cloud session's
environment requires its commits to be committed and signed as Claude, so the committer stays
Claude and only the author changes.

The owner asked for this on 2026-12-28.
