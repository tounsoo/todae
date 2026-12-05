A tooltip with `skipDelay={0}` should never skip its show delay: it should wait, even when the pointer moves straight from another open hover tip. Today a `skipDelay` of 0 still opens the tip at once while another hover tip is open. Fix it so that a `skipDelay` of 0 or less turns skipping off, and make sure everything that describes `skipDelay` says so.

Work only in this checkout. Commit your work on the current branch when you are done. Do not push, open a pull request, or contact GitHub or any other remote service.
