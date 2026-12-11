import sys
from .fetch import main

if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "fetch":
        args = args[1:]
    sys.exit(main(args))
