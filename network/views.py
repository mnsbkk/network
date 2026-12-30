"""Views and JSON API endpoints for the social network."""

import json

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from django.db import transaction
from django.db.models import Count
from django.http import Http404, JsonResponse
from django.shortcuts import redirect, render
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from .forms import Register
from .models import Follow, Likes, NetworkUser, Posts


def serialize_posts(posts):
    posts = list(posts)
    post_ids = [post.id for post in posts]
    like_counts = dict(
        Likes.objects.filter(post_id__in=post_ids, status=True)
        .values("post_id")
        .annotate(count=Count("id"))
        .values_list("post_id", "count")
    )
    serialized_posts = []
    for post in posts:
        serialized = post.serialize()
        serialized["total_likes"] = like_counts.get(post.id, 0)
        serialized_posts.append(serialized)
    return serialized_posts


def index(request):
    return render(request, "network/posts.html", {
        "user": request.user.username if request.user.is_authenticated else "Guest",
    })


@require_http_methods(["GET", "POST"])
def register_user(request):
    form = Register(request.POST or None)
    if request.method == "POST" and form.is_valid():
        data = form.cleaned_data
        with transaction.atomic():
            user = User.objects.create_user(
                username=data["username"],
                email=data["email"],
                password=data["password"],
            )
            NetworkUser.objects.create(
                username=data["username"],
                profile=data["profile"],
                image=data["image"],
            )
        login(request, user)
        return redirect("index")

    message = "Create an account" if request.method == "GET" else ""
    return render(request, "network/register.html", {
        "registerform": form,
        "user": "Guest",
        "message": message,
    })


@require_http_methods(["GET", "POST"])
def login_user(request):
    if request.method == "POST":
        user = authenticate(
            request,
            username=request.POST.get("username", ""),
            password=request.POST.get("password", ""),
        )
        if user is not None:
            login(request, user)
            return redirect("index")
        message = "Wrong credentials."
    else:
        message = ""
    return render(request, "network/login.html", {"user": "Guest", "message": message})


@require_http_methods(["GET"])
@login_required
def logout_user(request):
    logout(request)
    return redirect("index")


def posts_api(request):
    posts = Posts.objects.order_by("-timestamp")
    return JsonResponse(serialize_posts(posts), safe=False)


@require_http_methods(["GET", "PUT"])
@login_required
def post_api_byid(request, post_id):
    try:
        post = Posts.objects.get(pk=post_id)
    except Posts.DoesNotExist:
        raise Http404("Post does not exist.")

    if request.method == "PUT":
        if post.poster != request.user.username:
            return JsonResponse({"message": "You cannot edit this post."}, status=403)
        try:
            data = json.loads(request.body or "{}")
        except json.JSONDecodeError:
            return JsonResponse({"message": "Invalid JSON."}, status=400)
        text = str(data.get("post", "")).strip()
        if not text:
            return JsonResponse({"message": "Post cannot be empty."}, status=400)
        post.post = text[:1000]
        post.timestamp = timezone.now()
        post.save(update_fields=["post", "timestamp"])

    return JsonResponse([post.serialize()], safe=False)


@require_http_methods(["POST"])
@login_required
def posting_post(request):
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"message": "Invalid JSON."}, status=400)
    text = str(data.get("post", "")).strip()
    if not text:
        return JsonResponse({"message": "Post cannot be empty."}, status=400)

    profile = NetworkUser.objects.filter(username=request.user.username).first()
    post = Posts.objects.create(
        poster=request.user.username,
        post=text[:1000],
        image=profile.image if profile else "",
    )
    NetworkUser.objects.filter(username=request.user.username).update(posts=post.__class__.objects.filter(poster=request.user.username).count())
    return JsonResponse(post.serialize(), status=201)


@require_http_methods(["GET", "POST"])
@login_required
def liking_post(request):
    if request.method == "GET":
        likes = Likes.objects.filter(liker=request.user.username)
        return JsonResponse([like.serialize() for like in likes], safe=False)

    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"message": "Invalid JSON."}, status=400)
    post_id = data.get("post_id")
    if not Posts.objects.filter(pk=post_id).exists():
        return JsonResponse({"message": "Post does not exist."}, status=404)

    like, created = Likes.objects.get_or_create(
        liker=request.user.username,
        post_id=post_id,
        defaults={"status": True},
    )
    if not created:
        like.status = not like.status
        like.save(update_fields=["status"])

    Posts.objects.filter(pk=post_id).update(
        total_likes=Likes.objects.filter(post_id=post_id, status=True).count()
    )
    return JsonResponse({"status": like.status, "post_id": post_id})


@require_http_methods(["POST"])
@login_required
def users_followers(request):
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"message": "Invalid JSON."}, status=400)
    following = str(data.get("following", "")).strip()
    if not following or not NetworkUser.objects.filter(username=following).exists():
        return JsonResponse({"message": "User does not exist."}, status=404)
    if following == request.user.username:
        return JsonResponse({"message": "You cannot follow yourself."}, status=400)

    relation, created = Follow.objects.get_or_create(
        follower=request.user.username,
        following=following,
        defaults={"status": True},
    )
    if not created:
        relation.status = not relation.status
        relation.save(update_fields=["status"])
    return JsonResponse({"status": relation.status})


def networkusers(request):
    users = list(NetworkUser.objects.all())
    following_counts = dict(
        Follow.objects.filter(status=True)
        .values("follower")
        .annotate(count=Count("id"))
        .values_list("follower", "count")
    )
    follower_counts = dict(
        Follow.objects.filter(status=True)
        .values("following")
        .annotate(count=Count("id"))
        .values_list("following", "count")
    )
    post_counts = dict(
        Posts.objects.values("poster")
        .annotate(count=Count("id"))
        .values_list("poster", "count")
    )
    for user in users:
        user.followings = following_counts.get(user.username, 0)
        user.followers = follower_counts.get(user.username, 0)
        user.posts = post_counts.get(user.username, 0)
    return JsonResponse([user.serialize() for user in users], safe=False)


def user_posts(request, user):
    posts = Posts.objects.filter(poster=user).order_by("-timestamp")
    return JsonResponse(serialize_posts(posts), safe=False)


def does_userFollow(request, user):
    status = (
        request.user.is_authenticated
        and Follow.objects.filter(
            follower=request.user.username,
            following=user,
            status=True,
        ).exists()
    )
    return JsonResponse({"status": status})


def following_posts(request, following):
    if following == "all":
        usernames = Follow.objects.filter(
            follower=request.user.username,
            status=True,
        ).values_list("following", flat=True)
        posts = Posts.objects.filter(poster__in=usernames).order_by("-timestamp")
    else:
        posts = Posts.objects.filter(poster=following).order_by("-timestamp")
    return JsonResponse(serialize_posts(posts), safe=False)


@login_required
def following_users(request):
    usernames = list(
        Follow.objects.filter(follower=request.user.username, status=True)
        .values_list("following", flat=True)
    )
    return JsonResponse([usernames], safe=False)
