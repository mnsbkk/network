# Network

Network is a Django social feed application with registration, login, posting, editing, likes, profiles, and following feeds.

## Features

- Authenticated post creation and post ownership checks
- Like/unlike and follow/unfollow interactions
- User profiles and following feed
- Responsive, paginated feed with live search
- Light/dark theme preference saved in the browser
- React-powered post composer with a live character counter
- Bootstrap 5 UI components and Bootstrap Icons
- SQLite development database

The interface loads Bootstrap, Bootstrap Icons, and React 18 from their public CDNs. An internet connection is needed for those assets; the Django app and static files remain served locally.

## Requirements

- Python 3.10 or newer
- VS Code with the Python extension (optional)

## Setup

```bash
python -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Open http://127.0.0.1:8000.

In VS Code, run **Tasks: Run Task > Setup Django environment**, then **Run Django app**. The launch configuration `Django: runserver` is also available under Run and Debug.

## Configuration

Environment variables:

- `DJANGO_SECRET_KEY`: Django secret key
- `DJANGO_DEBUG`: `true` or `false`
- `DJANGO_ALLOWED_HOSTS`: comma-separated hostnames

Example:

```bash
export DJANGO_SECRET_KEY="replace-with-a-long-random-value"
export DJANGO_DEBUG=true
export DJANGO_ALLOWED_HOSTS="127.0.0.1,localhost"
```

## Tests

```bash
.venv/bin/python manage.py test
```
