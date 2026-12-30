"""Database models for the network application."""

from django.db import models
from django.utils import timezone


DEFAULT_PROFILE_IMAGE = (
    "https://az-pe.com/wp-content/uploads/2018/05/"
    "blank-profile-picture-973460_960_720-200x200.png"
)

class NetworkUser(models.Model):
    username = models.CharField(max_length=30, unique=True)
    profile = models.CharField(max_length=100)
    image = models.URLField()
    followers = models.PositiveIntegerField(default=0)
    followings = models.PositiveIntegerField(default=0)
    posts = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ("username",)

    def __str__(self):
        return f"{self.id} {self.username} has {self.followers} {self.followings} and {self.posts} posts"

    def serialize(self):
        return {
            "id": self.id,
            "username": self.username,
            "profile": self.profile,
            "image": self.image,
            "followers": self.followers,
            "following": self.followings,
            "posts": self.posts
        }



class Posts(models.Model):
    poster = models.CharField(max_length=30, db_index=True)
    image = models.URLField(default=DEFAULT_PROFILE_IMAGE)
    post = models.TextField(max_length=1000)
    timestamp = models.DateTimeField(auto_now_add=True)
    total_likes = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ("-timestamp",)
        indexes = [models.Index(fields=("poster", "-timestamp"), name="post_poster_time_idx")]

    def __str__(self):
        return f"{self.id} {self.poster} {self.image} {self.post} {self.timestamp} {self.total_likes}"

    def serialize(self):
        return {
            "id": self.id,
            "poster": self.poster,
            "image": self.image,
            "post": self.post,
            "timestamp": timezone.localtime(self.timestamp).strftime("%b %d %Y, %I:%M %p"),
            "total_likes": self.total_likes

        }

# This will keep Followers records
class Follow(models.Model):
    follower = models.CharField(max_length=30)
    following = models.CharField(max_length=30)
    status = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("follower", "following"), name="unique_follow_relation"),
        ]
        indexes = [models.Index(fields=("follower", "status"), name="follow_follower_status_idx")]

    def __str__(self):
        return f" {self.id} Follower {self.follower} is following {self.following} = {self.status}"

    def serialize(self):
        return {
            "id": self.id,
            "follower": self.follower,
            "following": self.following,
            "status": self.status
        }

# This will keep the "likes" record
class Likes(models.Model):
    liker = models.CharField(max_length=30)
    post_id = models.IntegerField()
    status = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("liker", "post_id"), name="unique_like_relation"),
        ]
        indexes = [models.Index(fields=("post_id", "status"), name="like_post_status_idx")]

    def __str__(self):
        return f"{self.id} {self.liker} {self.post_id} {self.status}"

    def serialize(self):
        return {
            "id": self.id,
            "liker": self.liker,
            "post_id": self.post_id,
            "status": self.status
        }









